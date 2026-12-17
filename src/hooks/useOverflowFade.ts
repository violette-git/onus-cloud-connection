import { useEffect, useRef, useState } from "react";

/**
 * Watches a sideways-scrolling row and returns a class that fades the edge that still
 * has hidden items, so people can see there is more without a scrollbar.
 */
export function useOverflowFade<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const next = { start: max > 1 && el.scrollLeft > 1, end: max > 1 && el.scrollLeft < max - 1 };
      setEdges((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);

  const fadeClass = edges.start && edges.end ? "fade-both" : edges.end ? "fade-end" : edges.start ? "fade-start" : undefined;
  return { ref, fadeClass };
}
