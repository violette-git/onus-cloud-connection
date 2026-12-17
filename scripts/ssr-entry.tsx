// Server-render entry used only by scripts/ssr-check.mjs (loaded through Vite's SSR loader).
// Renders the real App at a URL with a chosen auth state and a given QueryClient.
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthState } from "../src/auth/AuthProvider";
import { ToastProvider } from "../src/components/Toast";
import { App } from "../src/App";
import type { Profile } from "../src/lib/types";

export { renderToPipeableStream } from "react-dom/server";

// retryOnMount is off so a failed query renders its error state on the next pass instead of looking like a fresh load.
export function makeClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false, staleTime: Infinity, refetchOnWindowFocus: false } } });
}

export function makeAuth(user: { id: string; email: string } | null, profile: Profile | null): AuthState {
  return {
    session: null,
    user: user as AuthState["user"],
    profile,
    loading: false,
    profileLoading: false,
    profileError: null,
    recovering: false,
    refreshProfile: async () => undefined,
    signOut: async () => undefined,
  };
}

export function app(url: string, client: QueryClient, auth: AuthState): ReactElement {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AuthContext.Provider value={auth}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
