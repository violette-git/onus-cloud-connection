/**
 * 9. Weather Takes on a song page. The player cues the take that fits the listener's moment: their
 * clock always, their weather only after they press Match my weather. The creator lists the takes in
 * the editor under the player. Until the database has the feature, this is just the normal player.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CloudSun, LocateFixed, MapPin, Plus, Search, Trash2, X } from "lucide-react";
import type { Song } from "../lib/types";
import { friendlyError } from "../lib/errors";
import { SUNO_SONG_LINK_ERROR } from "../lib/features/shared";
import { hasShortLink } from "../lib/features/new/sunoLink";
import { settleSunoLink } from "../lib/features/sunoLink";
import {
  MAX_TAKES,
  MOMENT_INFO,
  TAKE_LABEL_MAX,
  TIME_MOMENTS,
  WEATHER_MOMENTS,
  askDevicePosition,
  fetchWeatherNow,
  listWeatherTakes,
  pickTake,
  readPlace,
  saveWeatherTakes,
  savePlace,
  searchCity,
  skyFromCode,
  takeSongId,
  weatherTakeKeys,
  type CityResult,
  type PlaceChoice,
  type TakeMoment,
  type WeatherNow,
  type WeatherTake,
} from "../lib/features/weatherTakes";
import { FieldShell, FormError, TextField, focusFirstInvalid } from "./Field";
import { SunoLinkField } from "./SunoLinkField";
import { SunoEmbed } from "./SunoEmbed";
import { useToast } from "./Toast";
import { Button, cx } from "./ui";
import { SongMedia } from "./SongMedia";

const WEATHER_STALE_MS = 15 * 60 * 1000;

function takeName(m: TakeMoment): string {
  return MOMENT_INFO[m].name;
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function tempText(c: number): string {
  return `${Math.round(c)}°C (${Math.round((c * 9) / 5 + 32)}°F)`;
}

function weatherText(w: WeatherNow): string {
  const sky = skyFromCode(w.code);
  return `${sky ? MOMENT_INFO[sky].label : "Mixed sky"}, ${tempText(w.tempC)}`;
}

/** Shown in place of the player while the takes, or the weather, are being looked up. */
function PlayerSkeleton({ text }: { text: string }) {
  return (
    <div className="overflow-hidden rounded-card border border-ink-600 bg-ink-900" aria-busy="true">
      <div className="skeleton h-[240px] w-full rounded-none" />
      <p className="border-t border-ink-600 px-4 py-2.5 text-xs text-fg-subtle">{text}</p>
    </div>
  );
}

export function WeatherTakesPlayer({ song, isOwner }: { song: Song; isOwner: boolean }) {
  const takesQ = useQuery({ queryKey: weatherTakeKeys.song(song.id), queryFn: () => listWeatherTakes(song.id), staleTime: 60_000 });
  const [place, setPlaceState] = useState<PlaceChoice>(() => readPlace());
  const [now] = useState(() => new Date());
  const [manual, setManual] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const setPlace = (p: PlaceChoice) => {
    savePlace(p);
    setPlaceState(p);
    setManual(null);
  };
  const takes = takesQ.data ?? [];
  const hasTakes = takes.length > 0;
  const weatherQ = useQuery({
    queryKey: ["open-meteo", place.kind === "place" ? place.lat : null, place.kind === "place" ? place.lon : null],
    enabled: place.kind === "place" && hasTakes,
    queryFn: () => (place.kind === "place" ? fetchWeatherNow(place.lat, place.lon) : Promise.reject(new Error("No place"))),
    staleTime: WEATHER_STALE_MS,
    retry: 1,
  });

  const fallbackPlayer = (
    <SongMedia song={song} onAir={{ id: song.id, title: song.title, href: `/songs/${song.id}` }} />
  );

  if (takesQ.isLoading) return <PlayerSkeleton text="Loading the player." />;
  // Not in the database yet, or could not be read: the plain player, and no feature.
  if (takesQ.isError || takesQ.data === null || takesQ.data === undefined) {
    return (
      <div className="space-y-2">
        {fallbackPlayer}
        {isOwner && takesQ.isError && <p className="text-xs text-fg-subtle">Weather takes could not be loaded right now.</p>}
      </div>
    );
  }

  const editor = editing && (
    <TakesEditor
      song={song}
      takes={takes}
      onDone={() => {
        setEditing(false);
        setManual(null);
      }}
    />
  );

  if (!hasTakes) {
    return (
      <div className="space-y-4">
        {fallbackPlayer}
        {isOwner &&
          (editing ? (
            editor
          ) : (
            <section aria-labelledby="wt-setup-h" className="rounded-card border border-dashed border-line/70 bg-ink-900/70 px-4 py-4 sm:px-5">
              <h2 id="wt-setup-h" className="flex items-center gap-2 text-base font-[750] normal-case">
                <CloudSun className="h-4 w-4 text-fg-soft" aria-hidden /> Weather takes
              </h2>
              <p className="mt-1 max-w-xl text-sm text-fg-muted">
                Give this song other takes for moments like rain, late night or the first cold day. Listeners hear the take that fits their clock, and their weather
                if they ask.
              </p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => setEditing(true)}>
                <Plus className="h-4 w-4" aria-hidden /> Set up weather takes
              </Button>
            </section>
          ))}
      </div>
    );
  }

  const weatherPending = place.kind === "place" && weatherQ.isPending;
  const weather = place.kind === "place" ? (weatherQ.data ?? null) : null;
  const pick = pickTake(takes, now, weather);
  const activeId = manual ?? (pick.take ? pick.take.id : "main");
  const active = activeId === "main" ? null : (takes.find((t) => t.id === activeId) ?? null);
  const activeSongId = active ? (active.suno_song_id ?? takeSongId(active.suno_url)) : null;
  const tapeText = active ? `${capital(takeName(active.moment))} take` : "Main take";
  const placeName = place.kind === "place" && place.name ? place.name : "your area";

  let why: string;
  if (manual) why = "You picked this take.";
  else if (pick.reason === "weather" && active) why = `Cued for ${MOMENT_INFO[active.moment].now} in ${placeName}.`;
  else if (pick.reason === "time" && active) why = `Cued for ${MOMENT_INFO[active.moment].now} on your clock.`;
  else why = "No take fits this moment, so the main take is cued.";

  return (
    <section aria-label="Player and weather takes" className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="tape">{tapeText}</span>
        <p className="text-sm text-fg-muted" aria-live="polite">
          {weatherPending ? "Checking the weather." : why}
        </p>
        {manual && (
          <button type="button" className="btn-quiet" onClick={() => setManual(null)}>
            Back to the matched take
          </button>
        )}
      </div>

      {weatherPending ? (
        <PlayerSkeleton text={`Checking the weather in ${placeName} to pick a take.`} />
      ) : active && activeSongId ? (
        <SunoEmbed
          key={active.id}
          id={activeSongId}
          url={active.suno_url}
          title={`${song.title}, ${takeName(active.moment)} take`}
          onAir={{ id: song.id, title: song.title, href: `/songs/${song.id}` }}
        />
      ) : (
        fallbackPlayer
      )}

      <WeatherControl place={place} onPlace={setPlace} weather={weather} failed={place.kind === "place" && weatherQ.isError} />

      <OtherTakes song={song} takes={takes} activeId={activeId} matchedId={pick.take ? pick.take.id : "main"} onPick={(id) => setManual(id)} />

      {isOwner &&
        (editing ? (
          editor
        ) : (
          <div>
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <CloudSun className="h-4 w-4" aria-hidden /> Edit weather takes
            </Button>
          </div>
        ))}
    </section>
  );
}

/* ------------------------------------------------------------------ listener: the list of takes */

function OtherTakes({
  song,
  takes,
  activeId,
  matchedId,
  onPick,
}: {
  song: Song;
  takes: WeatherTake[];
  activeId: string;
  matchedId: string;
  onPick: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const items: Array<{ id: string; name: string; label: string | null; when: string }> = [
    { id: "main", name: "Main take", label: null, when: "The song's own link." },
    ...takes.map((t) => ({ id: t.id, name: `${capital(takeName(t.moment))} take`, label: t.label, when: MOMENT_INFO[t.moment].when })),
  ];
  return (
    <div className="rounded-card border border-ink-600 bg-ink-900">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-card px-4 py-2 text-left text-sm font-semibold text-fg hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
      >
        <span>
          {open ? "Hide the other takes" : "Hear the other takes"} <span className="font-normal text-fg-muted">({items.length} in all)</span>
        </span>
        <ArrowDown className={cx("h-4 w-4 shrink-0 text-fg-soft", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <ul id={listId} className="border-t border-ink-600">
          {items.map((it) => {
            const isActive = it.id === activeId;
            return (
              <li key={it.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink-600 px-4 py-2.5 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-fg">
                    {it.name}
                    {it.id === matchedId && <span className="ml-2 font-normal text-fg-muted">(fits now)</span>}
                  </p>
                  <p className="break-words text-xs text-fg-muted">
                    {it.label ? `${it.label}. ` : ""}
                    {it.when}
                  </p>
                </div>
                {isActive ? (
                  <span className="inline-flex min-h-8 items-center rounded-sm border-[1.5px] border-line px-2.5 font-mono text-xs font-semibold uppercase text-fg-soft simple:normal-case">
                    In the player
                  </span>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => onPick(it.id)}>
                    Cue it<span className="sr-only">: {it.name} of {song.title}</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ listener: match my weather */

function WeatherControl({
  place,
  onPlace,
  weather,
  failed,
}: {
  place: PlaceChoice;
  onPlace: (p: PlaceChoice) => void;
  weather: WeatherNow | null;
  failed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        {place.kind === "time" ? (
          <>
            <span className="text-fg-muted">Takes follow your clock.</span>
            {!open && (
              <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
                <CloudSun className="h-4 w-4" aria-hidden /> Match my weather
              </Button>
            )}
          </>
        ) : (
          <>
            <span className="flex min-w-0 items-center gap-1.5 text-fg-soft">
              <MapPin className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
              <span className="min-w-0 break-words">
                {failed
                  ? `The weather in ${place.name || "your area"} could not be checked, so takes follow your clock.`
                  : weather
                    ? `${weatherText(weather)} in ${place.name || "your area"}.`
                    : `Weather in ${place.name || "your area"}.`}
              </span>
            </span>
            {!open && (
              <>
                <button type="button" className="btn-quiet" onClick={() => setOpen(true)}>
                  Change place
                </button>
                <button type="button" className="btn-quiet" onClick={() => onPlace({ kind: "time" })}>
                  Stop matching weather
                </button>
              </>
            )}
          </>
        )}
      </div>
      {open && (
        <PlacePicker
          onChosen={(p) => {
            onPlace(p);
            close();
          }}
          onCancel={close}
        />
      )}
    </div>
  );
}

function PlacePicker({ onChosen, onCancel }: { onChosen: (p: PlaceChoice) => void; onCancel: () => void }) {
  const [city, setCity] = useState("");
  const [results, setResults] = useState<CityResult[] | null>(null);
  const [busy, setBusy] = useState<"device" | "city" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const useDevice = async () => {
    setBusy("device");
    setError(null);
    try {
      const pos = await askDevicePosition();
      onChosen({ kind: "place", source: "device", name: "", lat: pos.lat, lon: pos.lon });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your location could not be found. Type a city instead.");
    } finally {
      setBusy(null);
    }
  };

  const find = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (city.trim().length < 2) {
      setError("Type at least 2 letters of a city or town.");
      return;
    }
    setBusy("city");
    setError(null);
    try {
      const found = await searchCity(city);
      setResults(found);
    } catch {
      setError("The place search could not be reached. Try again in a moment.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4 rounded-card border border-ink-600 bg-ink-850 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 ref={headingRef} tabIndex={-1} className="text-base font-[750] normal-case focus:outline-none">
          Match my weather
        </h3>
        <button type="button" className="btn-quiet" onClick={onCancel}>
          <X className="h-4 w-4" aria-hidden /> Cancel
        </button>
      </div>
      <p className="max-w-xl text-sm text-fg-muted">
        Your place is used only to look up the weather right now, so the song can cue a rain or snow take. It is rounded to about 10 km and sent straight from
        your browser to Open-Meteo, a free weather service. ONUS never receives or stores it. Your choice is kept on this device only.
      </p>
      <div>
        <Button variant="secondary" size="sm" onClick={() => void useDevice()} loading={busy === "device"} disabled={busy !== null}>
          <LocateFixed className="h-4 w-4" aria-hidden /> Use my location
        </Button>
        <p className="field-hint">Your browser will ask first.</p>
      </div>
      <form onSubmit={find} noValidate className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <TextField label="Or type a city" optional value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} autoComplete="address-level2" placeholder="Birmingham" />
          </div>
          <Button type="submit" variant="secondary" loading={busy === "city"} disabled={busy !== null}>
            <Search className="h-4 w-4" aria-hidden /> Find
          </Button>
        </div>
      </form>
      <FormError message={error} />
      {results && (
        <div aria-live="polite">
          {results.length === 0 ? (
            <p className="text-sm text-fg-muted">No places found with that name. Check the spelling or try a nearby city.</p>
          ) : (
            <ul className="flex flex-col gap-1.5" aria-label="Places found">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => onChosen({ kind: "place", source: "city", name: r.name, lat: r.lat, lon: r.lon })}
                    className="flex min-h-11 w-full items-center gap-2 rounded-sm border-[1.5px] border-line px-3 py-2 text-left text-sm hover:border-fg hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
                    <span className="min-w-0">
                      <span className="font-semibold text-fg">{r.name}</span>
                      {r.detail && <span className="text-fg-muted">, {r.detail}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ creator: the editor */

interface Row {
  key: string;
  moment: TakeMoment | "";
  url: string;
  label: string;
}

interface RowErrors {
  moment?: string;
  url?: string;
}

let rowSeq = 0;
const newRow = (r?: Partial<Row>): Row => ({ key: `row-${++rowSeq}`, moment: "", url: "", label: "", ...r });

function TakesEditor({ song, takes, onDone }: { song: Song; takes: WeatherTake[]; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [list, setList] = useState<Row[]>(() =>
    takes.length ? takes.map((t) => newRow({ moment: t.moment, url: t.suno_url, label: t.label ?? "" })) : [newRow()],
  );
  const [errors, setErrors] = useState<Record<string, RowErrors>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const update = (key: string, patch: Partial<Row>) => {
    setList((l) => l.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    if (patch.url !== undefined) setErrors((x) => (x[key]?.url ? { ...x, [key]: { ...x[key], url: undefined } } : x));
  };
  const move = (i: number, by: -1 | 1) =>
    setList((l) => {
      const j = i + by;
      if (j < 0 || j >= l.length) return l;
      const next = [...l];
      [next[i], next[j]] = [next[j]!, next[i]!];
      return next;
    });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: Record<string, RowErrors> = {};
    const seen = new Set<string>();
    const short = list.some((r) => hasShortLink(r.url));
    if (short) setBusy(true);
    const links = await Promise.all(list.map((r) => settleSunoLink(r.url)));
    if (short) setBusy(false);
    for (const [i, r] of list.entries()) {
      const re: RowErrors = {};
      if (!r.moment) re.moment = "Pick a moment for this take.";
      else if (seen.has(r.moment)) re.moment = `Another take already has ${MOMENT_INFO[r.moment].label}. Each moment can have one take.`;
      if (r.moment) seen.add(r.moment);
      const link = links[i]!;
      if (!link.url) re.url = "Paste the Suno link of this take.";
      else if (!takeSongId(link.url)) re.url = link.error ?? SUNO_SONG_LINK_ERROR;
      if (re.moment || re.url) next[r.key] = re;
    }
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      await saveWeatherTakes(
        song.id,
        list.map((r, i) => ({ moment: r.moment as TakeMoment, suno_url: links[i]!.url, label: r.label.trim() || null })),
      );
      await qc.invalidateQueries({ queryKey: weatherTakeKeys.song(song.id) });
      toast.success(list.length ? "Weather takes saved." : "Weather takes removed.");
      onDone();
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-card border border-ink-600 bg-ink-850 p-4 sm:p-5" aria-labelledby="wt-edit-h">
      <div>
        <h3 id="wt-edit-h" ref={headingRef} tabIndex={-1} className="text-base font-[750] normal-case focus:outline-none">
          Weather takes for {song.title}
        </h3>
        <p className="mt-1 max-w-xl text-sm text-fg-muted">
          Paste other takes of this song from Suno and give each one a moment. Listeners hear the one that fits their clock, or their weather if they turn
          that on. Order matters: when two moments fit at once, like rain on a cold day, the take higher up wins. When nothing fits, the main take plays.
        </p>
      </div>

      {list.length === 0 ? (
        <p className="rounded-card border border-dashed border-ink-500 px-4 py-4 text-sm text-fg-muted">
          No takes in the list. Save to remove weather takes from this song, or add one.
        </p>
      ) : (
        <ol className="space-y-3">
          {list.map((r, i) => (
            <TakeRow
              key={r.key}
              row={r}
              index={i}
              count={list.length}
              errors={errors[r.key]}
              onChange={(patch) => update(r.key, patch)}
              onMove={(by) => move(i, by)}
              onRemove={() => setList((l) => l.filter((x) => x.key !== r.key))}
            />
          ))}
        </ol>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" size="sm" onClick={() => setList((l) => [...l, newRow()])} disabled={list.length >= MAX_TAKES}>
          <Plus className="h-4 w-4" aria-hidden /> Add a take
        </Button>
        <span className="text-xs text-fg-subtle">
          {list.length} of {MAX_TAKES} takes{list.length >= MAX_TAKES ? ". That is the most a song can have." : "."}
        </span>
      </div>

      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save weather takes
        </Button>
      </div>
      <p className="text-xs text-fg-subtle">
        New to this? See <Link to="/help#word-weather-takes" className="link">Weather takes</Link> in Help.
      </p>
    </form>
  );
}

function TakeRow({
  row,
  index,
  count,
  errors,
  onChange,
  onMove,
  onRemove,
}: {
  row: Row;
  index: number;
  count: number;
  errors?: RowErrors;
  onChange: (patch: Partial<Row>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const selectId = useId();
  const n = index + 1;
  const hint = row.moment ? MOMENT_INFO[row.moment].when : "A time of day, or a kind of weather.";
  return (
    <li className="rounded-card border border-ink-600 bg-ink-900 p-3 sm:p-4">
      <fieldset className="space-y-3">
        <legend className="flex items-center gap-2 text-sm font-semibold text-fg">
          <span className="boxnum">{n}</span> Take {n}
        </legend>
        <FieldShell label="Moment" id={selectId} hint={hint} error={errors?.moment}>
          <select
            id={selectId}
            className="input h-11 py-0"
            value={row.moment}
            onChange={(e) => onChange({ moment: e.target.value as TakeMoment | "" })}
            aria-invalid={errors?.moment ? true : undefined}
            aria-required
            aria-describedby={`${errors?.moment ? `${selectId}-error ` : ""}${selectId}-hint`}
          >
            <option value="">Pick a moment</option>
            <optgroup label="Time of day">
              {TIME_MOMENTS.map((m) => (
                <option key={m} value={m}>
                  {MOMENT_INFO[m].label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Weather">
              {WEATHER_MOMENTS.map((m) => (
                <option key={m} value={m}>
                  {MOMENT_INFO[m].label}
                </option>
              ))}
            </optgroup>
          </select>
        </FieldShell>
        <SunoLinkField label="Suno link of this take" value={row.url} onChange={(url) => onChange({ url })} error={errors?.url} />
        <TextField
          label="Short name"
          optional
          value={row.label}
          onChange={(e) => onChange({ label: e.target.value })}
          maxLength={TAKE_LABEL_MAX}
          showCount
          hint="What is different about this take, like slower, just piano."
        />
        <div className="flex flex-wrap gap-1">
          <button type="button" className="btn-quiet disabled:pointer-events-none disabled:opacity-50" onClick={() => onMove(-1)} disabled={index === 0}>
            <ArrowUp className="h-4 w-4" aria-hidden /> Move up<span className="sr-only"> take {n}</span>
          </button>
          <button type="button" className="btn-quiet disabled:pointer-events-none disabled:opacity-50" onClick={() => onMove(1)} disabled={index === count - 1}>
            <ArrowDown className="h-4 w-4" aria-hidden /> Move down<span className="sr-only"> take {n}</span>
          </button>
          <button type="button" className="btn-quiet btn-quiet-danger ml-auto" onClick={onRemove}>
            <Trash2 className="h-4 w-4" aria-hidden /> Remove<span className="sr-only"> take {n}</span>
          </button>
        </div>
      </fieldset>
    </li>
  );
}
