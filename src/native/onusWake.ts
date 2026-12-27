import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { WakePlan } from "../lib/features/new/wake";
import { pluginCan } from "./onusPlayer";

/** The wake-up song, kept and rung by the Android app itself (wake/OnusWakePlugin.kt). Older builds do not have it. */
export interface WakeStatus {
  plan: WakePlan | null;
  /** When it rings next (clock time, ms), a snooze included. */
  next: number | null;
  snoozed: boolean;
  /** Android lets ONUS ring on time. When false nothing rings. */
  allowed: boolean;
  /** Stop and Snooze can show on the lock screen. */
  notes: boolean;
  ringing: boolean;
}
interface OnusWakePlugin {
  get(): Promise<WakeStatus>;
  set(plan: Omit<WakePlan, "on">): Promise<WakeStatus>;
  clear(): Promise<WakeStatus>;
  stop(): Promise<WakeStatus>;
  snooze(): Promise<WakeStatus>;
  openSettings(): Promise<void>;
  addListener(event: "changed", fn: () => void): Promise<PluginListenerHandle>;
}
export const onusWake = registerPlugin<OnusWakePlugin>("OnusWake");
export const canWake = (): boolean => pluginCan("OnusWake", "set");
