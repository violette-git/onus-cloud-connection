import { useState } from "react";
import { Check, ImageDown, Link2 } from "lucide-react";
import type { FlyerInput } from "../lib/flyer";
import { useDisplayPrefs } from "../lib/displayPrefs";
import { track } from "../lib/track";
import { rememberMyShare, shareUrl } from "../lib/trendSignals";
import { useToast } from "./Toast";
import { Button } from "./ui";
import { shareOrigin } from "../lib/siteAddress";
import { canShareFiles } from "../native/onusShare";

/** What a page puts on its flyer. The address is the page's own unless given. */
export type FlyerContent = Omit<FlyerInput, "url" | "simple">;

/** Copies the current page link to the clipboard. With flyer, a Share flyer button sits next to it. */
export function ShareButton({ path, label = "Copy link", flyer }: { path: string; label?: string; flyer?: FlyerContent }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = shareUrl(shareOrigin(), path);
    try {
      rememberMyShare(path);
      await navigator.clipboard.writeText(url);
      track("share", { props: { via: "link" } });
      setCopied(true);
      toast.success("Link copied.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(`Copy did not work here. The link is ${url}`);
    }
  };
  const button = (
    <Button variant="secondary" size="sm" onClick={() => void copy()}>
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />} {copied ? "Copied" : label}
    </Button>
  );
  if (!flyer) return button;
  return (
    <>
      {button}
      <FlyerButton flyer={flyer} path={path} />
    </>
  );
}

/**
 * Makes a 1080 x 1350 PNG flyer of the page (src/lib/flyer.ts, loaded only when pressed) and
 * opens the share sheet with the image where the browser can share files, else downloads it.
 */
export function FlyerButton({ flyer, path, label = "Share flyer", className }: { flyer: FlyerContent; path: string; label?: string; className?: string }) {
  const toast = useToast();
  const [prefs] = useDisplayPrefs();
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const { FLYER_STUCK, renderFlyer, shareOrDownload, flyerFilename } = await import("../lib/flyer");
      const url = `${shareOrigin()}${path}`;
      const blob = await renderFlyer({ ...flyer, url, simple: prefs.simple });
      const result = await shareOrDownload(blob, flyerFilename(flyer.title), flyer.title, shareUrl(shareOrigin(), path));
      if (result === "stuck") return toast.error(FLYER_STUCK);
      rememberMyShare(path);
      if (result !== "cancelled") track("share", { props: { via: "flyer" } });
      if (result === "downloaded") toast.success(canShareFiles() ? "Flyer saved. Look in your phone's Pictures." : "Flyer saved. Look in your downloads.");
    } catch {
      toast.error("The flyer could not be made in this browser. Copy link still works.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="secondary" size="sm" className={className} loading={busy} onClick={() => void make()}>
      <ImageDown className="h-4 w-4" aria-hidden /> {label}
    </Button>
  );
}
