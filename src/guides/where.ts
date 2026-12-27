import { isAppShell } from "../app/shell";

/** True in the ONUS app, false on the website: some guides give the way in for one or the other. */
export const inApp = (): boolean => isAppShell();
