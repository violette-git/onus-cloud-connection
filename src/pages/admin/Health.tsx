import { useQuery } from "@tanstack/react-query";
import { agoText } from "../../lib/features/radioStream";
import { adminKeys, fetchBackups, fetchHealth, type AdminHealth } from "../../lib/features/admin";
import { backupRows } from "../../lib/features/backups";
import type { StreamNow } from "../../lib/features/radioStream";
import { heartbeatAge, heartbeatState, nowPlayingText, useDeckNow } from "./DeckStatus";
import { AdminHeader, CapGate, HealthCheck, Kpi, KpiGrid, Loadable, MoreLink, Panel, ago, fmt, useWhoami } from "./kit";
import type { AdminCap } from "../../lib/features/admin";

type State = "ok" | "warn" | "bad";

export default function AdminHealth() {
  return (
    <CapGate cap="health">
      <HealthBody />
    </CapGate>
  );
}

function HealthBody() {
  const q = useQuery({ queryKey: adminKeys.health, queryFn: fetchHealth, refetchInterval: 60_000 });
  const backups = useQuery({ queryKey: adminKeys.backups, queryFn: fetchBackups, refetchInterval: 60_000 });
  const deck = useDeckNow();
  const me = useWhoami();
  /** Keep a check's link only when this role can open the page it goes to. */
  const gate = (r: Row): Row => (r.cap && !me.caps.includes(r.cap) ? { ...r, to: undefined } : r);
  return (
    <>
      <AdminHeader kicker="Admin" title="Health" line="Is everything running? Green is fine, amber is worth a look, red needs fixing." />
      <Loadable q={q} rows={8}>
        {(h) => {
          const deckChecks = deckRows(deck.data, deck.isError, deck.isLoading, h).map(gate);
          const dbChecks = dbRows(h).map(gate);
          const copyChecks: Row[] = backups.data
            ? backupRows(backups.data, Date.now())
            : [{ state: "warn", label: "Nightly copy", value: backups.isError ? "no answer" : "checking", why: backups.isError ? "The database did not say how the copies are doing." : "Asking the database." }];
          const can = (c: AdminCap) => me.caps.includes(c);
          const all = [...deckChecks, ...dbChecks, ...copyChecks];
          const bad = all.filter((c) => c.state === "bad").length;
          const warn = all.filter((c) => c.state === "warn").length;
          return (
            <div className="space-y-6">
              <KpiGrid className="xl:grid-cols-4">
                <Kpi label="Checks passing" value={`${all.length - bad - warn}/${all.length}`} note={bad ? `${bad} need fixing` : warn ? `${warn} worth a look` : "All green"} tone={bad ? "danger" : warn ? "warn" : "accent"} to={bad || warn ? `#${firstNotOk(deckChecks, dbChecks, copyChecks)}` : "#health-deck"} />
                <Kpi label="Events, 24 h" value={fmt(h.events_24h)} note={`Last one ${ago(h.last_event_at)}`} tone="fg" to={can("analytics") ? "/admin/analytics?days=7" : "#health-db"} />
                <Kpi label="Errors, 24 h" value={fmt(h.errors_24h)} note="Error events from every app" tone={h.errors_24h > 50 ? "danger" : "fg"} to={can("errors") ? "/admin/errors" : "#health-db"} />
                <Kpi label="Radio ahead" value={`${fmt(h.schedule_ahead_min)} min`} note="Songs scheduled past now" tone="fg" to={can("radio") ? "/admin/radio" : can("songs") ? "/admin/songs?filter=on_radio" : "#health-db"} />
              </KpiGrid>
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Tape Deck and stream" id="health-deck" bodyClass="p-0" meta={can("radio") ? <MoreLink to="/admin/radio">Radio page</MoreLink> : null}>
                  {deckChecks.map((c) => (
                    <HealthCheck key={c.label} state={c.state} label={c.label} value={c.value} why={c.why} to={c.to} toLabel={c.toLabel} />
                  ))}
                </Panel>
                <Panel title="Database and radio" id="health-db" bodyClass="p-0" meta={can("errors") ? <MoreLink to="/admin/errors">Errors</MoreLink> : null}>
                  {dbChecks.map((c) => (
                    <HealthCheck key={c.label} state={c.state} label={c.label} value={c.value} why={c.why} to={c.to} toLabel={c.toLabel} />
                  ))}
                </Panel>
                <Panel title="Backups" id="health-backups" bodyClass="p-0">
                  {copyChecks.map((c) => (
                    <HealthCheck key={c.label} state={c.state} label={c.label} value={c.value} why={c.why} />
                  ))}
                </Panel>
              </div>
              <p className="font-mono text-xs text-fg-subtle">Database clock: {new Date(h.db_now).toLocaleString("en-US")}</p>
            </div>
          );
        }}
      </Loadable>
    </>
  );
}

interface Row {
  state: State;
  label: string;
  value: string;
  why: string;
  /** Where to see more or fix it, and the cap that page needs. */
  to?: string;
  toLabel?: string;
  cap?: AdminCap;
}

/** The panel holding the first check that is not green. */
function firstNotOk(deck: Row[], db: Row[], copies: Row[]): string {
  if (deck.some((r) => r.state !== "ok")) return "health-deck";
  if (db.some((r) => r.state !== "ok")) return "health-db";
  return copies.some((r) => r.state !== "ok") ? "health-backups-h" : "health-deck";
}

const RADIO = { to: "/admin/radio", toLabel: "Radio page", cap: "radio" as AdminCap };

function deckRows(now: StreamNow | undefined, isError: boolean, isLoading: boolean, h: AdminHealth): Row[] {
  if (isLoading) return [{ state: "warn", label: "Tape Deck heartbeat", value: "checking", why: "Asking the stream what is on.", ...RADIO }];
  if (isError) {
    return [
      { state: "bad", label: "Tape Deck heartbeat", value: "no answer", why: "The stream did not answer. Is the PC with the Tape Deck on and online?", ...RADIO },
      { state: h.stream_enabled ? "warn" : "ok", label: "Stream switch", value: h.stream_enabled ? "on" : "off", why: "Listeners hear the shared-clock radio until the stream answers.", ...RADIO },
    ];
  }
  const age = heartbeatAge(now);
  const hb = heartbeatState(age);
  const onAir = now?.fresh === true;
  return [
    {
      state: hb,
      label: "Tape Deck heartbeat",
      value: agoText(age),
      why: hb === "ok" ? "The deck checked in within the last minute." : hb === "warn" ? "The deck has been quiet for over a minute." : "The deck has not checked in for 5 minutes or more.",
      ...RADIO,
      toLabel: "Tape Deck on the Radio page",
    },
    {
      state: onAir ? "ok" : h.stream_enabled ? "warn" : "ok",
      label: "On air",
      value: onAir ? "yes" : "no",
      why: onAir ? "Listeners hear the live stream." : h.stream_enabled ? "The switch is on but the deck is not on air, so listeners hear the shared clock." : "The stream switch is off, so listeners hear the shared clock on purpose.",
      ...(onAir ? { to: "/admin/listeners", toLabel: "Who is listening", cap: "listeners" as AdminCap } : RADIO),
    },
    {
      state: now?.title || now?.kind !== "song" ? "ok" : "warn",
      label: "Now playing",
      value: nowPlayingText(now),
      why: "What the deck says is on air right now.",
      ...(now?.kind === "song" && now.song_id ? { to: `/admin/songs/${now.song_id}`, toLabel: "This song", cap: "songs" as AdminCap } : { to: "/radio", toLabel: "Hear the radio" }),
    },
    { state: "ok", label: "Stream switch", value: h.stream_enabled ? "on" : "off", why: "Change it on the Radio page or the Flags page.", ...RADIO },
  ];
}

function dbRows(h: AdminHealth): Row[] {
  const ahead = h.schedule_ahead_min;
  const flagsOff = h.flags.filter((f) => !f.enabled).map((f) => f.key);
  const lastEventMs = h.last_event_at ? Date.now() - new Date(h.last_event_at).getTime() : null;
  return [
    {
      state: ahead >= 60 ? "ok" : ahead >= 15 ? "warn" : "bad",
      label: "Radio schedule ahead",
      value: `${fmt(ahead)} min`,
      why: ahead >= 60 ? "Plenty of songs are lined up." : "The shared-clock schedule is running short. Check that songs are cleared for the radio.",
      ...(ahead >= 60 ? { to: "/admin/songs?filter=on_radio", toLabel: "Songs on the radio", cap: "songs" as AdminCap } : { to: "/admin/provenance", toLabel: "Radio review queue", cap: "provenance" as AdminCap }),
    },
    {
      state: h.tracks.active > 0 ? "ok" : "bad",
      label: "Song files",
      value: `${fmt(h.tracks.active)} active`,
      why: `${fmt(h.tracks.hidden)} hidden and ${fmt(h.tracks.removed)} removed.`,
      to: "/admin/songs?filter=has_file",
      toLabel: "Songs with a file",
      cap: "songs",
    },
    {
      state: h.files_without_car === 0 ? "ok" : "warn",
      label: "Files without a car version",
      value: fmt(h.files_without_car),
      why: "The car version is the smaller copy the Android app and cars play. Without it they stream the full file.",
      to: "/admin/songs?filter=has_file",
      toLabel: "Songs with a file",
      cap: "songs",
    },
    {
      state: h.upload_secret_set ? "ok" : "bad",
      label: "Upload secret set",
      value: h.upload_secret_set ? "yes" : "no",
      why: h.upload_secret_set ? "Song file uploads and the chat bridge can be signed." : "Song file uploads fail until the secret is added in the database (see README, Song files).",
      to: "/admin/flags",
      toLabel: "Song file uploads switch",
      cap: "flags",
    },
    {
      state: lastEventMs != null && lastEventMs < 3_600_000 ? "ok" : "warn",
      label: "Usage counting",
      value: `${fmt(h.events_24h)} in 24 h`,
      why: lastEventMs != null && lastEventMs < 3_600_000 ? "Anonymous counts are arriving." : "No counts in the last hour. Tracking may be off or the site may be quiet.",
      to: "/admin/analytics?days=7",
      toLabel: "Analytics",
      cap: "analytics",
    },
    {
      state: h.errors_24h > 50 ? "bad" : h.errors_24h > 10 ? "warn" : "ok",
      label: "Errors in 24 h",
      value: fmt(h.errors_24h),
      why: "See the Errors page for groups and stack traces.",
      to: "/admin/errors",
      toLabel: "Errors page",
      cap: "errors",
    },
    {
      state: flagsOff.length ? "warn" : "ok",
      label: "Feature flags",
      value: flagsOff.length ? `${flagsOff.length} off` : "all on",
      why: flagsOff.length ? `Off: ${flagsOff.join(", ")}.` : "Every feature is switched on.",
      to: flagsOff.length ? `/admin/flags#flag-${flagsOff[0]}` : "/admin/flags",
      toLabel: "Flags page",
      cap: "flags",
    },
  ];
}
