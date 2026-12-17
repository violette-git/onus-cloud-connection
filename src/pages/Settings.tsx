import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, LogOut } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import type { Profile } from "../lib/types";
import { GENRE_PRESETS, LIMITS, SKILL_PRESETS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { ChipInput } from "../components/ChipInput";
import { FormError, TextArea, TextField, Toggle } from "../components/Field";
import { ErrorState, PageLoading } from "../components/States";
import { Button } from "../components/ui";

type Errors = Partial<Record<"handle" | "display_name" | "bio" | "avatar_url" | "suno_handle", string>>;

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
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 4000);
    return () => clearTimeout(t);
  }, [saved]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    const h = handle.trim();
    const s = sunoHandle.trim().replace(/^@/, "");
    const a = avatarUrl.trim();
    if (!LIMITS.handle.pattern.test(h)) next.handle = "Use 3 to 24 letters, numbers or underscores.";
    if (displayName.trim().length > LIMITS.displayName) next.display_name = `Keep it under ${LIMITS.displayName} characters.`;
    if (bio.trim().length > LIMITS.bio) next.bio = `Keep it under ${LIMITS.bio} characters.`;
    if (a && !/^https:\/\/\S+$/.test(a)) next.avatar_url = "Use an image link that starts with https://";
    if (s && !LIMITS.sunoHandle.test(s)) next.suno_handle = "Use up to 40 letters, numbers, dots, dashes or underscores.";
    setErrors(next);
    if (Object.keys(next).length) return;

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
      })
      .eq("id", profile.id);
    setBusy(false);
    if (error) {
      if (error.code === "23505") setErrors({ handle: "That handle is taken. Try another one." });
      else setServerError(friendlyError(error));
      return;
    }
    setSunoHandle(s);
    setSaved(true);
    await refreshProfile();
    await qc.invalidateQueries({ queryKey: ["profile"] });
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
            hint={`Your page: ${window.location.host}/u/${handle || "handle"}`}
            error={errors.handle}
          />
          <TextField
            label="Display name"
            optional
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={LIMITS.displayName}
            autoComplete="name"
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
              error={errors.avatar_url}
            />
            <TextField
              label="Suno handle"
              optional
              prefix="@"
              value={sunoHandle}
              onChange={(e) => setSunoHandle(e.target.value.replace(/\s/g, ""))}
              maxLength={41}
              hint="We link to your public Suno profile."
              error={errors.suno_handle}
            />
          </div>
          <ChipInput label="Genres" optional value={genres} onChange={setGenres} presets={GENRE_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
          <ChipInput label="Skills" optional value={skills} onChange={setSkills} presets={SKILL_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
        </div>
      </section>

      <section className="card space-y-6 p-6 sm:p-8">
        <h2 className="text-lg font-semibold">Availability</h2>
        <Toggle checked={openRequests} onChange={setOpenRequests} label="Taking requests" description="Show a badge on your profile so people know you make custom songs." />
        <Toggle checked={openCollabs} onChange={setOpenCollabs} label="Open to collabs" description="Let other creators know you are up for working together." />
      </section>

      <FormError message={serverError} />
      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        {saved && (
          <span role="status" className="inline-flex items-center justify-center gap-1.5 text-sm text-success">
            <CheckCircle2 className="h-4 w-4" aria-hidden /> Saved
          </span>
        )}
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
            <ProfileForm key={profile.id} profile={profile} />
          ) : (
            <ErrorState error={new Error("Your profile is still being set up. Try again in a moment.")} onRetry={() => void refreshProfile()} />
          )}
        </div>
        <section className="card mt-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-lg font-semibold">Sign out</h2>
            <p className="mt-1 text-sm text-fg-muted">Sign out of ONUS on this device.</p>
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
