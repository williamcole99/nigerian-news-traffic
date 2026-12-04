'use client';
import { fmt } from '@/lib/format';
import type { LivePayload } from '@/lib/types';

/** Red news-ticker strip. Only visible in the brand theme (see brand.css). */
export function Ticker({ data }: { data: LivePayload | null }) {
  if (!data) return null;
  const t = data.totals, w = data.window;
  const items = [
    `${fmt(w.active)} people on site right now`,
    `${fmt(t.views)} page views today`,
    `${fmt(t.videos)} video plays`,
    `${fmt(t.finished)} watched to the end`,
    `${fmt(Math.max(0, t.visitors - t.botVisitors))} human visitors`,
    `${fmt(t.botViews)} bot views filtered`,
    ...data.cities.slice(0, 3).map((c) => `${c.city} · ${fmt(c.count)} views`),
  ];
  const run = [...items, ...items];
  return (
    <div className="ticker" aria-hidden>
      <div className="tl">Latest</div>
      <div className="tt"><div className="run">{run.map((s, i) => <span key={i}>{s}</span>)}</div></div>
    </div>
  );
}
