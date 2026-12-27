import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { releasePush, startPushBridge } from "../native/pushBridge";
import { startSessionBridge } from "../native/sessionBridge";
import { startHeardBridge } from "../native/heardBridge";
import type { Profile } from "../lib/types";
import { clearAllDrafts } from "../hooks/useDraft";
import { clearHistoryHere } from "../lib/history";

export interface AuthState {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  /** True until the stored session has been read. */
  loading: boolean;
  profileLoading: boolean;
  profileError: unknown;
  /** True right after a password recovery link opened the app. */
  recovering: boolean;
  refreshProfile: () => Promise<unknown>;
  signOut: () => Promise<void>;
}

/** Exported so the server-render check can supply a signed-in or signed-out state. */
export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => startSessionBridge(), []);
  useEffect(() => startPushBridge(), []);
  useEffect(() => startHeardBridge(), []);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session);
      })
      .catch(() => {
        /* no stored session or storage unavailable: treat as signed out */
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") {
        setRecovering(false);
        queryClient.removeQueries({ queryKey: ["me"] });
        queryClient.removeQueries({ queryKey: ["inbox"] });
        queryClient.removeQueries({ queryKey: ["unread"] });
        queryClient.removeQueries({ queryKey: ["notif-count"] });
        queryClient.removeQueries({ queryKey: ["notifications"] });
        queryClient.removeQueries({ queryKey: ["home-feed"] });
        queryClient.removeQueries({ queryKey: ["liked"] });
        queryClient.removeQueries({ queryKey: ["following-set"] });
        queryClient.removeQueries({ queryKey: ["history"] });
        queryClient.removeQueries({ queryKey: ["days"] });
        clearHistoryHere();
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const userId = session?.user.id;
  const profileQuery = useQuery({
    queryKey: ["me", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId!).maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      profile: profileQuery.data ?? null,
      loading,
      profileLoading: Boolean(userId) && profileQuery.isLoading,
      profileError: profileQuery.error,
      recovering,
      refreshProfile: () => profileQuery.refetch(),
      signOut: async () => {
        // First, while the server still knows who this is: this phone stops getting this person's pushes.
        await releasePush();
        // Try a normal sign out; if the server cannot be reached, still clear this browser.
        const result = await supabase.auth.signOut().catch((e: unknown) => ({ error: e }));
        if (result.error) await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
        // Unsent drafts stay private to the person who wrote them.
        clearAllDrafts();
        clearHistoryHere();
        setSession(null);
      },
    }),
    [session, loading, userId, profileQuery, recovering],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
