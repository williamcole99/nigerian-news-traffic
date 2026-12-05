'use client';
import { fmt, pct } from '@/lib/format';
import type { PeriodTotals } from '@/lib/types';

interface Props {
  title: string;
  note: string;
  totals: PeriodTotals | null;
}

export function PeriodStats({ title, note, totals }: Props) {
  const items = [
    { label: 'Page views', value: totals?.views, accent: 'var(--views)' },
    { label: 'Visitors', value: totals?.visitors, accent: 'var(--accent)' },
    { label: 'Clicks', value: totals?.clicks, accent: 'var(--clicks)' },
    { label: 'Video plays', value: totals?.videos, accent: 'var(--video)' },
  ];
  return (
    <div className="panel period">
      <div className="panel-h">
        <h2>{title}</h2>
        <span className="sub">{note}</span>
      </div>
      <div className="period-grid">
        {items.map((it) => (
          <div className="period-stat" key={it.label} style={{ ['--stat-accent' as string]: it.accent }}>
            <div className="period-label">{it.label}</div>
            <div className="period-value num">{it.value === undefined ? '—' : fmt(it.value)}</div>
          </div>
        ))}
      </div>
      {totals && (
        <div className="period-foot">
          <span>{fmt(totals.botViews)} bot views ({pct(totals.botViews, totals.views)}%)</span>
          <span>{fmt(totals.finished)} videos finished</span>
        </div>
      )}
    </div>
  );
}
