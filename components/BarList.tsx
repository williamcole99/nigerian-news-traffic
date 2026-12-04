'use client';
import { fmt } from '@/lib/format';

export interface BarItem { key: string; name: string; prefix?: string; suffix?: string; count: number }

export function BarList({ items, color, empty }: { items: BarItem[]; color: string; empty: string }) {
  if (!items.length) return <div className="empty">{empty}</div>;
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="bars" style={{ ['--bar-color' as string]: color }}>
      {items.map((it) => (
        <div className="bar-row" key={it.key}>
          <div className="bar-label">
            {it.prefix && <span className="flag">{it.prefix}</span>}
            <span className="name">{it.name}</span>
            {it.suffix && <span className="cc">{it.suffix}</span>}
          </div>
          <div className="bar-count num">{fmt(it.count)}</div>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(it.count / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
