import { useEffect, useRef } from 'react';

/** Counts from 0 to a number, after a delay. Returns a ref for the element that shows it. */
export const useCountUp = <E extends HTMLElement>(
  value: number,
  format: (n: number) => string,
  delay = 0,
  time = 900,
) => {
  const ref = useRef<E>(null);
  const write = useRef(format);
  useEffect(() => {
    let id = 0;
    const from = performance.now() + delay;
    const step = (now: number): void => {
      const t = Math.min(1, Math.max(0, (now - from) / time));
      if (ref.current) ref.current.textContent = write.current(value * (1 - (1 - t) ** 3));
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value, delay, time]);
  return ref;
};
