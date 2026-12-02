import { useEffect, useRef, useState } from "preact/hooks";

/** Numbers that count up and down instead of jumping (GDD Section 18). */
export function useAnimated(target: number, ms = 450): number {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  const start = useRef(0);
  const raf = useRef(0);
  useEffect(() => {
    from.current = shown;
    start.current = performance.now();
    cancelAnimationFrame(raf.current);
    const step = (now: number) => {
      const p = Math.min(1, (now - start.current) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(from.current + (target - from.current) * eased);
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [Math.round(target)]);
  return shown;
}
