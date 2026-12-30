// Self-hosted fonts (SIL OFL 1.1): Archivo with its width axis for display and reading, JetBrains Mono for labels.
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { InviteClaim } from "./components/InviteClaim";
import { AuthProvider } from "./auth/AuthProvider";
import { App } from "./App";
import { ToastProvider } from "./components/Toast";
import "./index.css";
import { applyPrefs, readPrefs } from "./lib/displayPrefs";
import { ErrorBoundary, installErrorCapture } from "./lib/errorCapture";
import { setUpPwa } from "./lib/pwa";

// Apply saved display choices before the first paint.
applyPrefs(readPrefs());
// Site errors go to the owner console (src/lib/errorCapture.tsx); nothing is sent when usage counts are off.
installErrorCapture();
// Installable app: catch the install prompt early and, in production on https, register /sw.js after load.
setUpPwa();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthProvider>
          <InviteClaim />
          <ToastProvider>
            <ErrorBoundary>
              <App />
            </ErrorBoundary>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
