import { setPhoneLog } from '../lib/history';
import { nativePlayer } from './onusPlayer';

/**
 * In the Android app the phone's own player sounds while the page sleeps, so it keeps the listening history's log
 * itself, and the page never notes what that player plays. Builds without the log keep no history of it.
 */
export function startHeardBridge(): void {
  if (nativePlayer.canHistory()) setPhoneLog({ take: () => nativePlayer.takeHeard(), set: (on) => nativePlayer.setHistory(on) });
}
