import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { embedHelloMessages, embedOriginOk, embedPauseMessage, embedTargetOrigin, readEmbedMessage, type EmbedKind } from "./embedMessages";
import { newPlayerId, playLock } from "./playLock";

/**
 * A player joins the play lock for as long as it is on the page. stop() is read fresh each time,
 * so it can use the latest state. Returns the player's id and claim/release for it.
 */
export function usePlaySource(kind: string, stop: () => void) {
  const [id] = useState(() => newPlayerId(kind));
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => playLock.register(id, () => stopRef.current()), [id]);
  const claim = useCallback(() => playLock.claim(id), [id]);
  const release = useCallback(() => playLock.release(id), [id]);
  return { id, claim, release };
}

/**
 * For embeds with no way to hear their play state (Suno, TikTok): the iframe loads only after the
 * listener presses Play on a card in its place (a click-to-load card). Loading claims the lock;
 * when another player claims it, the iframe is taken away again (back to the card), which stops
 * its sound. onUnload runs then.
 */
export function useClickToLoad(kind: string, onUnload?: () => void) {
  const [loaded, setLoaded] = useState(false);
  const loadedRef = useRef(false);
  const onUnloadRef = useRef(onUnload);
  onUnloadRef.current = onUnload;
  const { claim } = usePlaySource(kind, () => {
    if (!loadedRef.current) return;
    loadedRef.current = false;
    setLoaded(false);
    onUnloadRef.current?.();
  });
  const load = useCallback(() => {
    loadedRef.current = true;
    setLoaded(true);
    claim();
  }, [claim]);
  return { loaded, load };
}

/**
 * For YouTube and Vimeo players: listens to the player's own messages, claims the lock when it starts
 * playing, and pauses it with a message when another player claims the lock. Attach onLoad to the iframe.
 */
export function useEmbedLock(ref: RefObject<HTMLIFrameElement | null>, kind: EmbedKind, src: string) {
  const playing = useRef(false);
  const heard = useRef(false);
  const post = useCallback(
    (msg: string) => {
      try {
        ref.current?.contentWindow?.postMessage(msg, embedTargetOrigin(kind, src));
      } catch {
        /* the player is gone */
      }
    },
    [ref, kind, src],
  );
  // Always ask it to pause (harmless when it is not playing), in case its play message never came.
  const { id, claim, release } = usePlaySource(kind, () => post(embedPauseMessage(kind, id)));
  const hello = useCallback(() => embedHelloMessages(kind, id).forEach(post), [kind, id, post]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const frame = ref.current;
      if (!frame || e.source !== frame.contentWindow || !embedOriginOk(kind, e.origin)) return;
      heard.current = true;
      const signal = readEmbedMessage(kind, e.data);
      if (signal === "ready") hello();
      else if (signal === "playing" && !playing.current) {
        playing.current = true;
        claim();
      } else if (signal === "stopped" && playing.current) {
        playing.current = false;
        release();
      }
    };
    // Backup for a player that never answers: a click into it (the window loses focus to the frame)
    // most likely means play, so claim the lock then.
    const onBlur = () =>
      window.setTimeout(() => {
        if (!heard.current && ref.current && document.activeElement === ref.current) claim();
      }, 0);
    window.addEventListener("message", onMessage);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("blur", onBlur);
    };
  }, [ref, kind, claim, release, hello]);

  /** On iframe load: say hello, and again a few times until the player answers (YouTube needs that). */
  const onLoad = useCallback(() => {
    heard.current = false;
    playing.current = false;
    hello();
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      if (heard.current || tries > 10 || !ref.current) window.clearInterval(timer);
      else hello();
    }, 500);
  }, [hello, ref]);

  return { onLoad };
}
