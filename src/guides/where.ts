import { isAppShell } from "../app/shell";
import { canShareIn } from "../native/shareIn";

/** True in the ONUS app, false on the website: some guides give the way in for one or the other. */
export const inApp = (): boolean => isAppShell();

/** True in an app version that songs can be shared into from the Suno app. */
export const sharesIn = (): boolean => canShareIn();
