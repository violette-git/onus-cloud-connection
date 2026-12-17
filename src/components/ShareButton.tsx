import { useState } from "react";
import { Check, Link2 } from "lucide-react";
import { useToast } from "./Toast";
import { Button } from "./ui";

/** Copies the current page link to the clipboard. */
export function ShareButton({ path, label = "Copy link" }: { path: string; label?: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied.");
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error(`Copy did not work here. The link is ${url}`);
    }
  };
  return (
    <Button variant="secondary" size="sm" onClick={() => void copy()}>
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Link2 className="h-4 w-4" aria-hidden />} {copied ? "Copied" : label}
    </Button>
  );
}
