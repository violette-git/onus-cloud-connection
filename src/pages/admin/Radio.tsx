/**
 * /admin/radio: the switch for the ONUS server stream (radio_settings.stream_enabled through
 * radio_set_stream), the Tape Deck's live status and the AI hosts card. This replaces the old
 * standalone page (src/pages/RadioAdmin.tsx) inside the admin console.
 */
import { Link } from "react-router-dom";
import { HostsAdminCard } from "../../components/radio-player/HostsAdminCard";
import { ShoutsAdmin } from "../../components/radio-player/Shoutout";
import { agoText } from "../../lib/features/radioStream";
import { DeckCard, heartbeatAge, nowPlayingText, useDeckNow } from "./DeckStatus";
import { StreamSwitch } from "./StreamSwitch";
import { AdminHeader, CapGate, Panel } from "./kit";

export default function AdminRadio() {
  return (
    <CapGate cap="radio">
      <RadioBody />
    </CapGate>
  );
}

function RadioBody() {
  const deck = useDeckNow();
  const now = deck.data;
  const onAir = !deck.isError && now?.fresh === true;
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Radio"
        line="When the stream is on and the Tape Deck is on air, listeners hear the live server stream. Otherwise they hear the shared-clock radio."
        actions={
          <Link to="/admin/listeners" className="link text-sm">
            See listeners
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Stream switch" id="radio-switch">
          <StreamSwitch />
        </Panel>
        <DeckCard />
      </div>
      <Panel title="Live status" id="radio-status" className="mt-6">
        {deck.isLoading ? (
          <div className="skeleton h-16 w-full" aria-busy="true" />
        ) : deck.isError ? (
          <p className="text-sm text-warn">The stream did not answer. Listeners are on the shared clock.</p>
        ) : (
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
            <dt className="text-fg-muted">Listeners hear</dt>
            <dd data-testid="admin-mode">{onAir ? "The live stream" : "The shared clock"}</dd>
            <dt className="text-fg-muted">Tape Deck on air</dt>
            <dd>{onAir ? "Yes" : "No"}</dd>
            <dt className="text-fg-muted">Last heartbeat</dt>
            <dd>{agoText(heartbeatAge(now))}</dd>
            <dt className="text-fg-muted">Now playing</dt>
            <dd>{nowPlayingText(now)}</dd>
          </dl>
        )}
      </Panel>
      <Panel title="Dedications and voice messages" id="radio-shouts" className="mt-6">
        <ShoutsAdmin />
      </Panel>
      <HostsAdminCard />
    </>
  );
}
