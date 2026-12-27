/** Whether a picture made here can be saved or shared from this window. The phone app's own window can do neither. */
import { isOnusApp } from "./socialAuthCore";

export const inPhoneApp = (): boolean => typeof navigator !== "undefined" && isOnusApp(navigator.userAgent);
export const canKeepFiles = (): boolean => !inPhoneApp();
/** Where a saved picture is, for the message after it. */
export const savedPlace = (): string => "Look in your downloads.";
