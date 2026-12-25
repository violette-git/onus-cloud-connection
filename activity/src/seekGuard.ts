/**
 * Live radio: no skipping, no scrubbing, no seeking. The player itself moves the audio only to put the
 * listener on the shared clock's second (sync). Any other move of currentTime (a media key, a
 * keyboard shortcut, a lock screen scrubber, devtools) is put back to the live moment at once.
 *
 * Works on anything with currentTime and "seeking" events, so the node test drives it with a fake.
 */

export interface SeekableMedia {
  currentTime: number;
  addEventListener(type: "seeking", fn: () => void): void;
  removeEventListener(type: "seeking", fn: () => void): void;
}

/** How far from the live moment a seek may land before it is undone (seconds). */
export const SEEK_SLACK_S = 1.5;

export class SeekGuard {
  /** Seeks that came from sync() and have not fired their "seeking" event yet. */
  private sanctioned = 0;
  /** How many outside seeks were put back (for tests and the debug line). */
  reverted = 0;
  private readonly onSeeking: () => void;

  constructor(
    private readonly media: SeekableMedia,
    /** The live moment in the current file (seconds), or null when nothing should be playing. */
    private readonly live: () => number | null,
  ) {
    this.onSeeking = () => this.check();
    media.addEventListener("seeking", this.onSeeking);
  }

  /** The only way the player moves the audio: to the shared clock's second. */
  sync(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    this.sanctioned++;
    try {
      this.media.currentTime = seconds;
    } catch {
      this.sanctioned = Math.max(0, this.sanctioned - 1);
    }
  }

  private check(): void {
    if (this.sanctioned > 0) {
      this.sanctioned--;
      return;
    }
    const want = this.live();
    if (want == null) return;
    if (Math.abs(this.media.currentTime - want) <= SEEK_SLACK_S) return;
    this.reverted++;
    this.sync(want);
  }

  dispose(): void {
    this.media.removeEventListener("seeking", this.onSeeking);
  }
}
