/**
 * Whether a picture made here can be saved or shared from this window. In the phone app that takes the phone's own
 * share sheet, which older installs of the app do not have.
 */
import { canShareFiles } from "../native/onusShare";
import { isOnusApp } from "./socialAuthCore";

export const inPhoneApp = (): boolean => typeof navigator !== "undefined" && isOnusApp(navigator.userAgent);
export const canKeepFiles = (): boolean => !inPhoneApp() || canShareFiles();
/** Where a saved picture is, for the message after it. */
export const savedPlace = (): string => (canShareFiles() ? "Look in your phone's Pictures." : "Look in your downloads.");
