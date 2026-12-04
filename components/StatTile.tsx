'use client';
import { useEffect, useRef, useState } from 'react';
import { fmt } from '@/lib/format';
import { useCountUp } from './useCountUp';

interface Props {
  label: string;
  value: number;
  accent: string;
  sub?: string;
  chip?: { text: string; tone?: 'up' | 'hot' | 'bot' | 'neutral' };
}

export function StatTile({ label, value, accent, sub, chip }: Props) {
  const v = useCountUp(value);
  const [flash, setFlash] = useState(false);
  const prev = useRef(value);
  useEffect(() => {
    if (value > prev.current) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 700);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value]);
  return (
    <div className={`panel tile${flash ? ' flash' : ''}`} style={{ ['--tile-accent' as string]: accent }}>
      <div className="tile-label">
        <span>{label}</span>
      </div>
      <div className="tile-value num">{fmt(v)}</div>
      <div className="tile-sub">
        {chip && <span className={`chip ${chip.tone ?? 'neutral'}`}>{chip.text}</span>}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}
