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
  /** On the live stream: the program time being heard (UTC epoch ms), else null. Missing in builds before Dec 27, 2026. */
  programTime?: number | null;
  /** While radio is true: the channel on air (id and name) and its time block name, if any. */
  channel?: string | null;
  channelName?: string | null;
  block?: string | null;
  /** The ONUS song id of what is loaded, also for songs the car started (builds from Dec 2026 on). */
  songId?: string | null;
  repeat?: NativeRepeat;
  /** Songs in the phone's queue. */
  count?: number;
  /** When the sleep timer stops the sound (clock time, ms), null when off or not known yet. Missing in builds without the timer. */
  sleepAt?: number | null;
  /** The sleep timer ends with the song on now. */
  sleepEndOfSong?: boolean;
}

/** A song heard on this phone for 10 seconds or more, the radio's too. */
export interface HeardSong {
  songId: string;
  /** The radio channel it was on, null when the person picked it. */
  channel: string | null;
  /** Seconds really heard. */
  seconds: number;
  /** When it began (clock time, ms). */
  at: number;
}

export type NativeRepeat = 'off' | 'one' | 'all';

/** The radio channel the phone has selected, and what it has on air. */
export interface NativeRadioChannel {
  /** Selected channel id ("onus" until the listener picks another). */
  channel: string;
  name: string;
  /** True when the selected channel is the live (streamed) one. */
  live: boolean;
  /** Channel id the player has on air right now, null when the radio is not playing. */
  onAir: string | null;
  /** Block name on air ("Late Night"), null when none or the radio is not playing. */
  block: string | null;
  playing: boolean;
}

/** The channel lineup as the phone sees it (radio_lineup, cached; one station when offline). */
export interface NativeRadioLineup {
  station: string;
  tz: string;
  /** False when this is the built-in single station (radio_lineup could not be read). */
  fromServer: boolean;
  selected: string;
  channels: Array<{
    id: string;
    name: string;
    tagline?: string;
    live: boolean;
    genres: string[];
    block: { id: string; name: string; startsMs: number; endsMs: number } | null;
  }>;
}

/** Settings for the radio hosts in the Android app. */
export interface VoiceSettings {
  enabled: boolean;
  fadeOutMs: number;
  fadeInMs: number;
}

export interface VoiceInfo extends VoiceSettings {
  available: boolean;
  /** Only app builds from before the recorded hosts send this: they still speak with the phone's own voice. */
  voices?: string[];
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
  replaceQueue(options: { queue: NativeTrack[]; index: number }): Promise<void>;
  jump(options: { index: number }): Promise<void>;
  seek(options: { position: number }): Promise<void>;
  setRepeat(options: { mode: NativeRepeat }): Promise<void>;
  startRadio(options?: { channel?: string }): Promise<void>;
  setRadioChannel(options: { channel: string; tune?: boolean }): Promise<NativeRadioChannel>;
  getRadioChannel(): Promise<NativeRadioChannel>;
  getRadioLineup(options?: { refresh?: boolean }): Promise<NativeRadioLineup>;
  stopRadio(): Promise<void>;
  getState(): Promise<NativePlayerState>;
  getVoiceSettings(): Promise<VoiceInfo>;
  setVoiceSettings(options: Partial<VoiceSettings>): Promise<void>;
  /** Smooth blends between the songs of a queue. Older app versions don't know it. */
  setBlends(options: { on: boolean }): Promise<void>;
  getCarSettings(): Promise<CarSettings>;
  setCarSettings(options: { autoplay: boolean }): Promise<{ autoplay: boolean }>;
  setSleep(options: { minutes?: number; endOfSong?: boolean }): Promise<void>;
  clearSleep(): Promise<void>;
  setHistory(options: { on: boolean }): Promise<void>;
  takeHeard(): Promise<{ songs: HeardSong[] }>;
  setSession(options: { access_token: string | null; refresh_token: string | null; expires_at: number | null }): Promise<void>;
  addListener(event: 'state', fn: (state: NativePlayerState) => void): Promise<PluginListenerHandle>;
}

const OnusPlayer = registerPlugin<OnusPlayerPlugin>('OnusPlayer');

/** True only inside the ONUS Android app. On the web every call below does nothing. */
export const hasNativePlayer = (): boolean =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('OnusPlayer');

/** Older builds of the app lack the newer methods. Capacitor lists what each plugin in this build can do. */
export function pluginCan(plugin: string, method: string): boolean {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable(plugin)) return false;
  const headers = (Capacitor as { PluginHeaders?: Array<{ name: string; methods: Array<{ name: string }> }> }).PluginHeaders;
  return headers?.find((h) => h.name === plugin)?.methods.some((m) => m.name === method) ?? false;
}

/** What the phone's player said last, kept before anyone else hears it (see songLoaded). */
let last: NativePlayerState | null = null;

/** The radio, a host line, or the row that is still tuning in. */
export const isRadioItem = (st: NativePlayerState): boolean =>
  st.radio === true || st.currentId === 'radio' || Boolean(st.currentId?.startsWith('channel:'));

/** The phone has songs loaded, not the radio: stopping "the radio" now would take the songs away. */
export const songLoaded = (): boolean => Boolean(last?.currentId) && !isRadioItem(last!);

const skip = async (): Promise<void> => undefined;

export const nativePlayer = {
  play: (queue: NativeTrack[], index = 0) => (hasNativePlayer() ? OnusPlayer.play({ queue, index }) : skip()),
  pause: () => (hasNativePlayer() ? OnusPlayer.pause() : skip()),
  resume: () => (hasNativePlayer() ? OnusPlayer.resume() : skip()),
  next: () => (hasNativePlayer() ? OnusPlayer.next() : skip()),
  previous: () => (hasNativePlayer() ? OnusPlayer.previous() : skip()),
  stop: () => (hasNativePlayer() ? OnusPlayer.stop() : skip()),
  /** Swaps the songs around the one playing without interrupting it. Rejects when queue[index] is not that song. */
  replaceQueue: (queue: NativeTrack[], index: number) => (hasNativePlayer() ? OnusPlayer.replaceQueue({ queue, index }) : skip()),
  jump: (index: number) => (hasNativePlayer() ? OnusPlayer.jump({ index }) : skip()),
  /** Position in milliseconds. Does nothing on the radio, which is live. */
  seek: (position: number) => (hasNativePlayer() ? OnusPlayer.seek({ position }) : skip()),
  setRepeat: (mode: NativeRepeat) => (hasNativePlayer() ? OnusPlayer.setRepeat({ mode }) : skip()),
  /**
   * Tunes in to ONUS Radio in the phone's player, in step with everyone listening. With a channel
   * id it saves and plays that channel; without, the saved one.
   */
  startRadio: (channel?: string) =>
    hasNativePlayer() ? OnusPlayer.startRadio(channel ? { channel } : {}) : skip(),
  /**
   * Saves the selected channel on the phone (the car and the lock screen follow it). If the phone
   * is playing the radio it switches at once, unless tune is false. Null outside the app.
   */
  setRadioChannel: async (channel: string, tune = true): Promise<NativeRadioChannel | null> =>
    hasNativePlayer() ? OnusPlayer.setRadioChannel({ channel, tune }) : null,
  getRadioChannel: async (): Promise<NativeRadioChannel | null> =>
    hasNativePlayer() ? OnusPlayer.getRadioChannel() : null,
  getRadioLineup: async (refresh = false): Promise<NativeRadioLineup | null> =>
    hasNativePlayer() ? OnusPlayer.getRadioLineup({ refresh }) : null,
  stopRadio: () => (hasNativePlayer() ? OnusPlayer.stopRadio() : skip()),
  getState: async (): Promise<NativePlayerState | null> => (hasNativePlayer() ? (last = await OnusPlayer.getState()) : null),
  getVoiceSettings: async (): Promise<VoiceInfo | null> => (hasNativePlayer() ? OnusPlayer.getVoiceSettings() : null),
  setVoiceSettings: (s: Partial<VoiceSettings>) => (hasNativePlayer() ? OnusPlayer.setVoiceSettings(s) : skip()),
  setBlends: (on: boolean) => (hasNativePlayer() ? OnusPlayer.setBlends({ on }).catch(() => undefined) : skip()),
  getCarSettings: async (): Promise<CarSettings | null> => (hasNativePlayer() ? OnusPlayer.getCarSettings() : null),
  setCarSettings: async (autoplay: boolean): Promise<void> => {
    if (hasNativePlayer()) await OnusPlayer.setCarSettings({ autoplay });
  },
  /** The phone keeps the sleep timer itself. False: the page has to (src/app/phoneSleep.ts). */
  canSleep: (): boolean => pluginCan('OnusPlayer', 'setSleep'),
  setSleep: (options: { minutes?: number; endOfSong?: boolean }) => OnusPlayer.setSleep(options),
  clearSleep: () => OnusPlayer.clearSleep(),
  /**
   * The list of songs heard with the screen off. Off until it is turned on here, and signing out turns it off
   * and empties it, so call setHistory(true) again after each sign in of someone who keeps a history.
   */
  canHistory: (): boolean => pluginCan('OnusPlayer', 'takeHeard'),
  setHistory: async (on: boolean): Promise<void> => {
    if (pluginCan('OnusPlayer', 'setHistory')) await OnusPlayer.setHistory({ on });
  },
  /** The songs heard since the last call, oldest first (500 at most). Taking them empties the list. */
  takeHeard: async (): Promise<HeardSong[]> => (pluginCan('OnusPlayer', 'takeHeard') ? (await OnusPlayer.takeHeard()).songs : []),
  /** Calls fn with playing, position and current song id. Returns a function that stops listening. */
  onState: async (fn: (state: NativePlayerState) => void): Promise<() => void> => {
    if (!hasNativePlayer()) return () => undefined;
    const handle = await OnusPlayer.addListener('state', (st) => {
      last = st;
      fn(st);
    });
    return () => void handle.remove();
  },
};
