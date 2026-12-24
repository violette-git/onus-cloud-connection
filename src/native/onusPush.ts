import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/** What the phone says about push notifications (Android app only). */
export interface PushStatus {
  /** False when this build of the app came without Firebase. */
  available: boolean;
  /** "denied" also covers notifications switched off for ONUS in the phone's own settings. */
  permission: 'granted' | 'denied' | 'prompt';
  on: boolean;
  /** The id the server sends to. Can outlive "on" until Firebase confirms that push ended. */
  token?: string | null;
}

export interface PushTokenChange {
  token: string;
  previous?: string | null;
}

interface OnusPushPlugin {
  status(): Promise<PushStatus>;
  turnOn(): Promise<PushStatus>;
  turnOff(): Promise<PushStatus>;
  addListener(event: 'token', fn: (change: PushTokenChange) => void): Promise<PluginListenerHandle>;
}

const OnusPush = registerPlugin<OnusPushPlugin>('OnusPush');

/** True only inside an ONUS Android app that knows push. On the web every call below does nothing. */
export const hasNativePush = (): boolean => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('OnusPush');

export const nativePush = {
  status: async (): Promise<PushStatus | null> => (hasNativePush() ? OnusPush.status() : null),
  /** Asks for permission if needed. Resolves with on: false when the person says no. */
  turnOn: async (): Promise<PushStatus | null> => (hasNativePush() ? OnusPush.turnOn() : null),
  turnOff: async (): Promise<PushStatus | null> => (hasNativePush() ? OnusPush.turnOff() : null),
  /** Calls fn when Firebase gives this phone a new id. Returns a function that stops listening. */
  onToken: async (fn: (change: PushTokenChange) => void): Promise<() => void> => {
    if (!hasNativePush()) return () => undefined;
    const handle = await OnusPush.addListener('token', fn);
    return () => void handle.remove();
  },
};
