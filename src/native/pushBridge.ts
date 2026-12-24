/**
 * Push notifications between the phone and the server (table push_devices, migration
 * 20261224120000_onus_push_devices.sql). Does nothing on the website.
 */
import { supabase } from '../lib/supabase';
import { hasNativePush, nativePush, type PushStatus } from './onusPush';

async function saveDevice(token: string): Promise<void> {
  const { error } = await supabase.rpc('push_device_save', { p_token: token });
  if (error) throw error;
}

async function forgetDevice(token: string): Promise<void> {
  const { error } = await supabase.from('push_devices').delete().eq('token', token);
  if (error) throw error;
}

/** The switch, on: asks for permission, then tells the server about this phone. All or nothing. */
export async function turnPushOn(): Promise<PushStatus | null> {
  const st = await nativePush.turnOn();
  if (!st?.on || !st.token) return st;
  try {
    await saveDevice(st.token);
  } catch (e) {
    await nativePush.turnOff().catch(() => undefined);
    throw e;
  }
  return st;
}

/**
 * The switch, off. The phone always goes quiet, even when the server can't be reached: Firebase then
 * calls this phone's id dead, and the server removes it the next time it sends.
 */
export async function turnPushOff(): Promise<PushStatus | null> {
  const st = await nativePush.status();
  if (st?.token) await forgetDevice(st.token).catch(() => undefined);
  return nativePush.turnOff();
}

/** Signing out: this phone stops getting the person's pushes. Never holds up the sign out for long. */
export async function releasePush(): Promise<void> {
  if (!hasNativePush()) return;
  await Promise.race([turnPushOff().catch(() => undefined), new Promise((done) => setTimeout(done, 4000))]);
}

/** While the app is open: keeps the server's copy of this phone's id right. Never asks for permission. */
export function startPushBridge(): () => void {
  if (!hasNativePush()) return () => undefined;
  let saved = '';
  const sync = async (userId: string) => {
    const st = await nativePush.status();
    if (!st?.on || !st.token || saved === userId + st.token) return;
    await saveDevice(st.token);
    saved = userId + st.token;
  };
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    // Supabase calls made inside this callback would wait on the callback itself, so they run after it.
    setTimeout(() => {
      if (event === 'SIGNED_OUT') {
        saved = '';
        void nativePush.turnOff().catch(() => undefined);
      } else if (session) void sync(session.user.id).catch(() => undefined);
    }, 0);
  });
  const listening = nativePush.onToken(({ token, previous }) => {
    void saveDevice(token).catch(() => undefined);
    if (previous) void forgetDevice(previous).catch(() => undefined);
  });
  return () => {
    data.subscription.unsubscribe();
    void listening.then((stop) => stop()).catch(() => undefined);
  };
}
