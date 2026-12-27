/** Records a short voice message in the browser. Nothing leaves the device until it is sent. */
import { CALL_MAX_S, level, toRate, trim, wav, CALL_RATE } from "../features/new/shout";

export const canRecord = (): boolean => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined" && typeof AudioContext !== "undefined";

export interface Recording {
  /** Ends it and gives the message, or null when nothing was heard. */
  stop(): Promise<{ blob: Blob; seconds: number } | null>;
  /** Ends it and throws it away. */
  cancel(): void;
  /** How loud it is right now, 0 to 1. */
  loud(): number;
}

export async function startRecording(onFull: () => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new AudioContext();
  const meter = ctx.createAnalyser();
  meter.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(meter);
  const wave = new Float32Array(meter.fftSize);
  const parts: Blob[] = [];
  const rec = new MediaRecorder(stream);
  rec.ondataavailable = (e) => void (e.data.size && parts.push(e.data));
  const ended = new Promise<void>((done) => (rec.onstop = () => done()));
  rec.start();
  const timer = window.setTimeout(onFull, CALL_MAX_S * 1000);
  const close = () => {
    window.clearTimeout(timer);
    if (rec.state !== "inactive") rec.stop();
    stream.getTracks().forEach((t) => t.stop());
  };
  return {
    loud: () => {
      meter.getFloatTimeDomainData(wave);
      return Math.min(1, Math.max(...wave.map(Math.abs)) * 1.6);
    },
    cancel: () => {
      close();
      void ctx.close().catch(() => undefined);
    },
    stop: async () => {
      close();
      await ended;
      try {
        const heard = await ctx.decodeAudioData(await new Blob(parts, { type: rec.mimeType }).arrayBuffer());
        const one = level(trim(toRate(heard.getChannelData(0), heard.sampleRate).slice(0, CALL_RATE * CALL_MAX_S)));
        if (one.length < CALL_RATE || !one.some((s) => Math.abs(s) > 0.02)) return null;
        return { blob: new Blob([wav(one)], { type: "audio/wav" }), seconds: one.length / CALL_RATE };
      } finally {
        void ctx.close().catch(() => undefined);
      }
    },
  };
}
