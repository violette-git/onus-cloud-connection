import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/** One song handed to the phone's own player (Android app only). */
export interface NativeTrack {
  id: string;
  title: string;
  artist: string;
  artUrl?: string;
  audioUrl: string;
  explicit?: boolean;
}

export interface NativePlayerState {
  playing: boolean;
  position: number;
  duration: number;
  currentId: string | null;
  index: number;
  /** Song title and artist the phone's player shows (Android app only). */
  title?: string | null;
  artist?: string | null;
  /** True while the phone plays ONUS Radio on the shared clock. */
  radio?: boolean;
}

interface OnusPlayerPlugin {
  play(options: { queue: NativeTrack[]; index?: number }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  stop(): Promise<void>;
  startRadio(): Promise<void>;
  stopRadio(): Promise<void>;
  getState(): Promise<NativePlayerState>;
  addListener(event: 'state', fn: (state: NativePlayerState) => void): Promise<PluginListenerHandle>;
}

const OnusPlayer = registerPlugin<OnusPlayerPlugin>('OnusPlayer');

/** True only inside the ONUS Android app. On the web every call below does nothing. */
export const hasNativePlayer = (): boolean =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('OnusPlayer');

const skip = async (): Promise<void> => undefined;

export const nativePlayer = {
  play: (queue: NativeTrack[], index = 0) => (hasNativePlayer() ? OnusPlayer.play({ queue, index }) : skip()),
  pause: () => (hasNativePlayer() ? OnusPlayer.pause() : skip()),
  resume: () => (hasNativePlayer() ? OnusPlayer.resume() : skip()),
  next: () => (hasNativePlayer() ? OnusPlayer.next() : skip()),
  previous: () => (hasNativePlayer() ? OnusPlayer.previous() : skip()),
  stop: () => (hasNativePlayer() ? OnusPlayer.stop() : skip()),
  /** Tunes in to ONUS Radio in the phone's player, in step with everyone listening. */
  startRadio: () => (hasNativePlayer() ? OnusPlayer.startRadio() : skip()),
  stopRadio: () => (hasNativePlayer() ? OnusPlayer.stopRadio() : skip()),
  getState: async (): Promise<NativePlayerState | null> => (hasNativePlayer() ? OnusPlayer.getState() : null),
  /** Calls fn with playing, position and current song id. Returns a function that stops listening. */
  onState: async (fn: (state: NativePlayerState) => void): Promise<() => void> => {
    if (!hasNativePlayer()) return () => undefined;
    const handle = await OnusPlayer.addListener('state', fn);
    return () => void handle.remove();
  },
};
