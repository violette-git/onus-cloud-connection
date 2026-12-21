/**
 * The Hosts card on /admin/radio: are the cloud hosts (two AI hosts voiced by ElevenLabs) on, how much
 * of today's budget is used, and how to turn them on. The key never goes into ONUS: it is set in
 * Cloudflare Pages settings, and this card only reads GET /radio/status.
 */
import { useQuery } from "@tanstack/react-query";
import { fetchRadioStatus, radioKeys } from "../../lib/features/radio";

const ENV_ROWS: Array<[string, string]> = [
  ["ELEVENLABS_API_KEY", "Your ElevenLabs API key. Add it as an encrypted secret."],
  ["HOST_VOICE_A", "The ElevenLabs voice id for the first host."],
  ["HOST_VOICE_B", "The ElevenLabs voice id for the second host."],
  ["HOSTS_ENABLED", "Set to 1 to switch the hosts on. Anything else keeps them off."],
  ["HOST_NAME_A, HOST_NAME_B", "Optional. The hosts' names (Vesper and Rook if left out)."],
  ["HOSTS_MAX_CHARS_PER_DAY", "Optional. Most characters sent to ElevenLabs a day (20000 if left out)."],
];

export function HostsAdminCard() {
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 30_000 });
  const h = status.data?.hosts;
  const on = h?.enabled === true;
  return (
    <section className="card mt-8 space-y-3 p-6 sm:p-8" aria-labelledby="hosts-h">
      <h2 id="hosts-h" className="text-lg font-[750]">
        Hosts
      </h2>
      <p className="text-sm" data-testid="admin-hosts">
        {status.isLoading ? "Checking..." : on ? "Hosts are on for the shared clock channels." : "Hosts are off. Listeners hear the songs with no AI host voices."}
      </p>
      {on && (
        <p className="text-sm text-fg-muted">
          Used today: {(h?.chars_today ?? 0).toLocaleString()} of {(h?.max_chars_per_day ?? 20000).toLocaleString()} characters.
        </p>
      )}
      <p className="text-sm text-fg-muted">
        To turn them on, open your Cloudflare dashboard, go to the ONUS Pages project, then Settings, then Variables and Secrets, and add these for Production. Never type the key into ONUS. The change takes effect on the next deploy.
      </p>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        {ENV_ROWS.map(([name, what]) => (
          <div key={name} className="contents">
            <dt className="font-mono text-xs">{name}</dt>
            <dd className="text-fg-muted">{what}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
