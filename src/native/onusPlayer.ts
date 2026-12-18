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

/** Settings for Vesper, the radio host voice (the phone's own text to speech). */
export interface VoiceSettings {
  enabled: boolean;
  voiceName: string;
  speed: number;
  pitch: number;
  fadeOutMs: number;
  fadeInMs: number;
  duckLevel: number;
}

export interface VoiceInfo extends VoiceSettings {
  /** False when the phone has no working text to speech. */
  available: boolean;
  voices: string[];
}

/** Car settings kept on the phone. autoplay: start the radio when Android Auto connects. */
export interface CarSettings {
  autoplay: boolean;
  autoplayDefault: boolean;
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
  getVoiceSettings(): Promise<VoiceInfo>;
  setVoiceSettings(options: Partial<VoiceSettings>): Promise<void>;
  previewVoice(options: { line?: string }): Promise<{ spoken: boolean }>;
  getCarSettings(): Promise<CarSettings>;
  setCarSettings(options: { autoplay: boolean }): Promise<{ autoplay: boolean }>;
  setSession(options: { access_token: string | null; refresh_token: string | null; expires_at: number | null }): Promise<void>;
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
  getVoiceSettings: async (): Promise<VoiceInfo | null> => (hasNativePlayer() ? OnusPlayer.getVoiceSettings() : null),
  setVoiceSettings: (s: Partial<VoiceSettings>) => (hasNativePlayer() ? OnusPlayer.setVoiceSettings(s) : skip()),
  previewVoice: async (line?: string): Promise<boolean> =>
    hasNativePlayer() ? (await OnusPlayer.previewVoice({ line })).spoken : false,
  getCarSettings: async (): Promise<CarSettings | null> => (hasNativePlayer() ? OnusPlayer.getCarSettings() : null),
  setCarSettings: async (autoplay: boolean): Promise<void> => {
    if (hasNativePlayer()) await OnusPlayer.setCarSettings({ autoplay });
  },
  /** Calls fn with playing, position and current song id. Returns a function that stops listening. */
  onState: async (fn: (state: NativePlayerState) => void): Promise<() => void> => {
    if (!hasNativePlayer()) return () => undefined;
    const handle = await OnusPlayer.addListener('state', fn);
    return () => void handle.remove();
  },
};
