import { useQuery } from "@tanstack/react-query";
import { agoText } from "../../lib/features/radioStream";
import { adminKeys, fetchHealth, type AdminHealth } from "../../lib/features/admin";
import type { StreamNow } from "../../lib/features/radioStream";
import { heartbeatAge, heartbeatState, nowPlayingText, useDeckNow } from "./DeckStatus";
import { AdminHeader, CapGate, HealthCheck, Kpi, KpiGrid, Loadable, Panel, ago, fmt } from "./kit";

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
  const deck = useDeckNow();
  return (
    <>
      <AdminHeader kicker="Admin" title="Health" line="Is everything running? Green is fine, amber is worth a look, red needs fixing." />
      <Loadable q={q} rows={8}>
        {(h) => {
          const deckChecks = deckRows(deck.data, deck.isError, deck.isLoading, h);
          const dbChecks = dbRows(h);
          const all = [...deckChecks, ...dbChecks];
          const bad = all.filter((c) => c.state === "bad").length;
          const warn = all.filter((c) => c.state === "warn").length;
          return (
            <div className="space-y-6">
              <KpiGrid className="xl:grid-cols-4">
                <Kpi label="Checks passing" value={`${all.length - bad - warn}/${all.length}`} note={bad ? `${bad} need fixing` : warn ? `${warn} worth a look` : "All green"} tone={bad ? "danger" : warn ? "warn" : "accent"} />
                <Kpi label="Events, 24 h" value={fmt(h.events_24h)} note={`Last one ${ago(h.last_event_at)}`} tone="fg" />
                <Kpi label="Errors, 24 h" value={fmt(h.errors_24h)} note="Error events from every app" tone={h.errors_24h > 50 ? "danger" : "fg"} />
                <Kpi label="Radio ahead" value={`${fmt(h.schedule_ahead_min)} min`} note="Songs scheduled past now" tone="fg" />
              </KpiGrid>
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Tape Deck and stream" id="health-deck" bodyClass="p-0">
                  {deckChecks.map((c) => (
                    <HealthCheck key={c.label} {...c} />
                  ))}
                </Panel>
                <Panel title="Database and radio" id="health-db" bodyClass="p-0">
                  {dbChecks.map((c) => (
                    <HealthCheck key={c.label} {...c} />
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
}

function deckRows(now: StreamNow | undefined, isError: boolean, isLoading: boolean, h: AdminHealth): Row[] {
  if (isLoading) return [{ state: "warn", label: "Tape Deck heartbeat", value: "checking", why: "Asking the stream what is on." }];
  if (isError) {
    return [
      { state: "bad", label: "Tape Deck heartbeat", value: "no answer", why: "The stream did not answer. Is the PC with the Tape Deck on and online?" },
      { state: h.stream_enabled ? "warn" : "ok", label: "Stream switch", value: h.stream_enabled ? "on" : "off", why: "Listeners hear the shared-clock radio until the stream answers." },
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
    },
    {
      state: onAir ? "ok" : h.stream_enabled ? "warn" : "ok",
      label: "On air",
      value: onAir ? "yes" : "no",
      why: onAir ? "Listeners hear the live stream." : h.stream_enabled ? "The switch is on but the deck is not on air, so listeners hear the shared clock." : "The stream switch is off, so listeners hear the shared clock on purpose.",
    },
    { state: now?.title || now?.kind !== "song" ? "ok" : "warn", label: "Now playing", value: nowPlayingText(now), why: "What the deck says is on air right now." },
    { state: "ok", label: "Stream switch", value: h.stream_enabled ? "on" : "off", why: "Change it on the Radio page." },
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
    },
    {
      state: h.tracks.active > 0 ? "ok" : "bad",
      label: "Song files",
      value: `${fmt(h.tracks.active)} active`,
      why: `${fmt(h.tracks.hidden)} hidden and ${fmt(h.tracks.removed)} removed.`,
    },
    {
      state: h.files_without_car === 0 ? "ok" : "warn",
      label: "Files without a car version",
      value: fmt(h.files_without_car),
      why: "The car version is the smaller copy the Android app and cars play. Without it they stream the full file.",
    },
    {
      state: h.upload_secret_set ? "ok" : "bad",
      label: "Upload secret set",
      value: h.upload_secret_set ? "yes" : "no",
      why: h.upload_secret_set ? "Song file uploads and the chat bridge can be signed." : "Song file uploads fail until the secret is added in the database (see README, Song files).",
    },
    {
      state: lastEventMs != null && lastEventMs < 3_600_000 ? "ok" : "warn",
      label: "Usage counting",
      value: `${fmt(h.events_24h)} in 24 h`,
      why: lastEventMs != null && lastEventMs < 3_600_000 ? "Anonymous counts are arriving." : "No counts in the last hour. Tracking may be off or the site may be quiet.",
    },
    {
      state: h.errors_24h > 50 ? "bad" : h.errors_24h > 10 ? "warn" : "ok",
      label: "Errors in 24 h",
      value: fmt(h.errors_24h),
      why: "See the Errors page for groups and stack traces.",
    },
    {
      state: flagsOff.length ? "warn" : "ok",
      label: "Feature flags",
      value: flagsOff.length ? `${flagsOff.length} off` : "all on",
      why: flagsOff.length ? `Off: ${flagsOff.join(", ")}.` : "Every feature is switched on.",
    },
  ];
}
