'use client';
import { useEffect, useRef, useState } from 'react';

/** Tween a number towards its target so tiles tick up instead of jumping. */
export function useCountUp(target: number, ms = 700): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    const delta = target - begin;
    if (delta === 0) return;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(begin + delta * eased);
      setValue(v);
      if (p < 1) raf.current = requestAnimationFrame(step);
      else from.current = target;
    };
    raf.current = requestAnimationFrame(step);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); from.current = target; };
  }, [target, ms]);

  return value;
}
