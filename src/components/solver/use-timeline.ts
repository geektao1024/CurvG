import { useCallback, useEffect, useRef, useState } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A clock for a short scripted animation. `at` is the time in ms while it
 * plays and Infinity once finished (also the server render, so the HTML has
 * the finished state). `hold()` parks it at 0 — the first frame, waiting —
 * and `play()` runs it from 0 to `end`.
 */
export function useTimeline(end: number) {
  const [at, setAt] = useState(Number.POSITIVE_INFINITY);
  const frame = useRef(0);

  const play = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = now - start;
      if (elapsed >= end) {
        setAt(Number.POSITIVE_INFINITY);
        return;
      }
      setAt(elapsed);
      frame.current = requestAnimationFrame(tick);
    };
    setAt(0);
    frame.current = requestAnimationFrame(tick);
  }, [end]);

  const hold = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setAt(0);
  }, []);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return { at, play, hold };
}
