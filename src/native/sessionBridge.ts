import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

interface SessionPlugin {
  setSession(options: { access_token: string | null; refresh_token: string | null; expires_at: number | null }): Promise<void>;
}

/**
 * In the Android app only: hands the signed-in session to the phone's player, so Android Auto can
 * show Liked and Playlists and the heart works while the app is closed. While the page runs it owns
 * the session (Supabase refreshes it here and the new pair is passed on). Does nothing on the website.
 */
export function startSessionBridge(): () => void {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('OnusPlayer')) return () => undefined;
  const plugin = registerPlugin<SessionPlugin>('OnusPlayer');
  const send = (s: Session | null) =>
    plugin
      .setSession({
        access_token: s?.access_token ?? null,
        refresh_token: s?.refresh_token ?? null,
        expires_at: s?.expires_at ?? null,
      })
      .catch(() => undefined);
  const { data } = supabase.auth.onAuthStateChange((_event, next) => {
    void send(next);
  });
  return () => data.subscription.unsubscribe();
}
