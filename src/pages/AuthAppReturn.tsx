import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Pass, PassPage } from "../components/AuthPass";
import { inOnusApp } from "../lib/socialAuth";
import { appReturnIntent, appReturnLink, isAppleTouch } from "../lib/socialAuthCore";

/**
 * Shown in the phone's browser after someone signs in from the ONUS app. It hands the answer
 * to the app. Some browsers only open an app after a tap, so the button is always there.
 */
export default function AuthAppReturnPage() {
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    if (inOnusApp()) return;
    const apple = isAppleTouch(navigator.userAgent, navigator.maxTouchPoints);
    const { search, hash } = window.location;
    const to = apple ? appReturnLink(search, hash) : appReturnIntent(search, hash);
    setAddress(to);
    if (apple || /Android/i.test(navigator.userAgent)) window.location.replace(to);
  }, []);

  if (inOnusApp()) return <Navigate to={`/auth/callback${window.location.search}${window.location.hash}`} replace />;

  return (
    <PassPage radio={false}>
      <Pass>
        <div className="text-center">
          <h1>One more tap</h1>
          <p className="mt-3 text-sm">Go back to the ONUS app to finish signing in. You can close this page after.</p>
          <a href={address ?? undefined} className="pass-go mt-5">
            Open the ONUS app
          </a>
        </div>
      </Pass>
    </PassPage>
  );
}
