import { Capacitor } from "@capacitor/core";

/** The Android app from Google Play or a test file. This build also opens in a browser, which is not the installed app. */
export const inInstalledApp = (): boolean => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
