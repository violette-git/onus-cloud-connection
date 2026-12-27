/** "Let other apps look up my songs": a person's own switch in Settings. On until they turn it off; off works at once. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { friendlyError } from "../lib/errors";
import { fetchApiSharing, publicApiKeys, setApiSharing } from "../lib/features/publicApi";
import { FormError, Toggle } from "./Field";
import { useToast } from "./Toast";
import { Button } from "./ui";

export function ApiSharingCard({ uid }: { uid: string }) {
  const q = useQuery({ queryKey: publicApiKeys.sharing(uid), queryFn: () => fetchApiSharing(uid), staleTime: 30_000 });
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const now = await setApiSharing(on);
      qc.setQueryData(publicApiKeys.sharing(uid), now);
      toast.success(now ? "On. Other apps can look up your songs." : "Off. Other apps can't look up your songs.");
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save that just now. Nothing changed. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="other-apps" className="card mt-8 scroll-mt-24 p-6 sm:p-8" aria-labelledby="api-sharing-h">
      <h2 id="api-sharing-h" className="text-lg font-[750]">
        Other apps and ONUS
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        Other apps can look up songs on ONUS and link to them. They get your song titles, genres and labels, your name, your bio, your playlists and links to your pages.
      </p>
      <p className="mb-6 mt-2 text-sm text-fg-muted">
        They never get your song files, your email or your messages.{" "}
        <Link to="/privacy" className="link">
          Privacy
        </Link>
      </p>
      {q.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
          <span>ONUS could not read this switch just now.</span>
          <Button variant="secondary" size="sm" className="!min-h-[44px] sm:min-h-0" onClick={() => void q.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="space-y-3" aria-busy={q.isLoading || busy}>
          <Toggle
            checked={q.data === true}
            onChange={(on) => void change(on)}
            disabled={busy || q.data === undefined}
            label="Let other apps look up my songs"
            description="Turn it off and your page, songs and playlists leave the next answer ONUS gives. Apps are asked to refresh what they show every 24 hours."
          />
          <FormError message={error} />
        </div>
      )}
    </section>
  );
}
