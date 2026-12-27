/** /scenes and /scenes/:key: a city's artists and its top 10. A scene opens with three artists. */
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { FormError } from "../components/Field";
import { ShareButton } from "../components/ShareButton";
import { EmptyState, ErrorState, PageLoading, SkeletonCards } from "../components/States";
import { PersonRow, SignInCard, SongRows, TogetherNav, useRun } from "../components/Together";
import { Button, ButtonLink } from "../components/ui";
import { fetchMyCity, fetchScene, fetchScenes, setMyCity, togetherKeys } from "../lib/features/together";
import { field } from "./Parties";

export default function ScenesPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: togetherKeys.scenes, queryFn: fetchScenes, staleTime: 60_000 });
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Together" title="City scenes" description="The top 10 of a city, by the artists who stand for it. A city opens when three of them have joined." />
      <TogetherNav />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {q.isLoading ? (
            <SkeletonCards count={2} />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !q.data?.length ? (
            <EmptyState icon={<MapPin className="h-5 w-5" aria-hidden />} title="No city is open yet" body="Add yours. It opens as soon as three artists stand for it." />
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {q.data.map((c) => (
                <li key={c.key} className="card min-w-0 p-5" data-testid="scene">
                  <Link to={`/scenes/${c.key}`} className="text-xl font-[750] leading-snug hover:underline">
                    {c.city}
                  </Link>
                  <p className="text-sm text-fg-muted">
                    {c.region}, {c.artists} artists
                  </p>
                  {c.top && <p className="mt-3 truncate text-sm">On top: {c.top.title}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <section aria-labelledby="city-h" className="min-w-0">
          <h2 id="city-h" className="text-xl font-[750]">
            Your city
          </h2>
          {user ? <MyCity /> : <SignInCard text="Artists pick the city they stand for." cta="Sign in to add yours" />}
        </section>
      </div>
    </div>
  );
}

function MyCity() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: [...togetherKeys.scenes, "mine"], queryFn: fetchMyCity });
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const { busy, error, setError, run } = useRun(() => qc.invalidateQueries({ queryKey: togetherKeys.scenes }));
  const was = q.data ?? null;
  useEffect(() => {
    setCity(was?.city ?? "");
    setRegion(was?.region ?? "");
  }, [was?.city, was?.region]);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!city.trim() || !region.trim()) return setError("Add the city and the state or country.");
    await run("save", () => setMyCity(city.trim(), region.trim()));
  };
  return (
    <form onSubmit={save} noValidate className="mt-4 space-y-5">
      <label className="block text-sm font-semibold">
        City
        <input value={city} maxLength={40} onChange={(e) => setCity(e.target.value)} placeholder="Birmingham" className={field} />
      </label>
      <label className="block text-sm font-semibold">
        State or country
        <input value={region} maxLength={40} onChange={(e) => setRegion(e.target.value)} placeholder="AL" className={field} />
      </label>
      <p className="text-sm text-fg-muted">Everyone can see your name on the city's page. ONUS never reads your location, only what you type here.</p>
      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={busy === "save"}>
          Save
        </Button>
        {was && (
          <>
            <ButtonLink to={`/scenes/${was.key}`} variant="secondary">
              Open {was.city}
            </ButtonLink>
            <Button variant="ghost" loading={busy === "drop"} onClick={() => void run("drop", () => setMyCity("", ""))}>
              Take it off
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

export function ScenePage() {
  const { key = "" } = useParams();
  const { user } = useAuth();
  const q = useQuery({ queryKey: [...togetherKeys.scenes, "one", key, user?.id ?? ""], queryFn: () => fetchScene(key), staleTime: 60_000 });
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  const s = q.data;
  if (!s)
    return (
      <div className="container-onus py-16">
        <EmptyState title="This city isn't open yet" body="A city opens when three artists stand for it." action={<ButtonLink to="/scenes">See the cities</ButtonLink>} />
      </div>
    );
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="City scene" title={`${s.city}, ${s.region}`} description={s.open ? `The top 10 from ${s.count} artists who stand for ${s.city}.` : undefined} actions={<ShareButton path={`/scenes/${s.key}`} label="Copy the link" />} />
      {!s.open ? (
        <div className="card mt-10 p-6">
          <p className="text-lg font-[750]">You're early.</p>
          <p className="mt-1 text-fg-soft">{s.city} opens when three artists stand for it. Send the link to someone who makes music there.</p>
        </div>
      ) : (
        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section aria-label="Top 10" className="min-w-0">
            <SongRows songs={s.chart} />
          </section>
          <section aria-labelledby="art-h" className="min-w-0">
            <h2 id="art-h" className="text-xl font-[750]">
              The artists
            </h2>
            <ul className="mt-4 space-y-4">
              {s.artists.map((p) => (
                <li key={p.id}>
                  <PersonRow person={p} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
