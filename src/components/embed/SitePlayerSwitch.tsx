/**
 * "Let my songs play on other websites": the artist's own switch, in Settings and where the code for a player is.
 * Off until they turn it on. Nothing else on ONUS turns it on.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { friendlyError } from "../../lib/errors";
import { SITE_PLAYER_GRANT, fetchSitePlayer, setSitePlayer, sitePlayerKeys } from "../../lib/features/sitePlayer";
import { FormError, Toggle } from "../Field";
import { useToast } from "../Toast";
import { Button } from "../ui";

export function useSitePlayer(uid: string | null | undefined) {
  return useQuery({ queryKey: sitePlayerKeys.mine(uid ?? ""), queryFn: () => fetchSitePlayer(uid!), enabled: Boolean(uid), staleTime: 30_000 });
}

export function SitePlayerSwitch({ uid }: { uid: string }) {
  const q = useSitePlayer(uid);
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const now = await setSitePlayer(on);
      qc.setQueryData(sitePlayerKeys.mine(uid), now);
      await qc.invalidateQueries({ queryKey: sitePlayerKeys.songs });
      toast.success(now ? "On. Your songs can play on other websites." : "Off. Your songs play only on ONUS.");
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save that just now. Nothing changed. Try again."));
    } finally {
      setBusy(false);
    }
  };

  if (q.isError)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
        <span>ONUS could not read this switch just now.</span>
        <Button variant="secondary" size="sm" className="!min-h-[44px] sm:min-h-0" onClick={() => void q.refetch()}>
          Try again
        </Button>
      </div>
    );
  return (
    <div className="space-y-3" aria-busy={q.isLoading || busy}>
      <Toggle checked={q.data === true} onChange={(on) => void change(on)} disabled={busy || q.data === undefined} label="Let my songs play on other websites" description={SITE_PLAYER_GRANT} />
      <FormError message={error} />
    </div>
  );
}

/** The Settings card. */
export function SitePlayerCard({ uid }: { uid: string }) {
  return (
    <section id="other-websites" className="card mt-8 scroll-mt-24 p-6 sm:p-8" aria-labelledby="site-player-h">
      <h2 id="site-player-h" className="text-lg font-[750]">
        Other websites
      </h2>
      <p className="mb-6 mt-1 text-sm text-fg-muted">
        Anyone can put an ONUS player on their own page. Your songs show their name there, and play only when you turn this on. It covers songs with a song file.{" "}
        <Link to="/terms" className="link">
          Terms
        </Link>
      </p>
      <SitePlayerSwitch uid={uid} />
    </section>
  );
}
