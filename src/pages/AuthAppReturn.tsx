import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Smartphone } from "lucide-react";
import { buttonClass } from "../components/ui";
import { inOnusApp } from "../lib/socialAuth";
import { appReturnIntent } from "../lib/socialAuthCore";

/**
 * Shown in the phone's browser after someone signs in from the ONUS Android app. It hands the one-time code
 * to the app. Some browsers only open an app after a tap, so the button is always there.
 */
export default function AuthAppReturnPage() {
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    if (inOnusApp()) return;
    const to = appReturnIntent(window.location.search);
    setAddress(to);
    if (/Android/i.test(navigator.userAgent)) window.location.replace(to);
  }, []);

  if (inOnusApp()) return <Navigate to={`/auth/callback${window.location.search}`} replace />;

  return (
    <div className="container-onus py-12 sm:py-20">
      <div className="card mx-auto max-w-md p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center border-[1.5px] border-line text-fg-soft">
          <Smartphone className="h-6 w-6" aria-hidden />
        </div>
        <h1 className="mt-5 text-2xl font-extrabold">One more tap</h1>
        <p className="mt-2 text-sm text-fg-muted">Go back to the ONUS app to finish signing in. You can close this page after.</p>
        <a href={address ?? undefined} className={buttonClass("primary", "lg", "mt-6 w-full")}>
          Open the ONUS app
        </a>
      </div>
    </div>
  );
}
