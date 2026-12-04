'use client';
import { useMemo, useState } from 'react';
import type { SeriesPoint } from '@/lib/types';

const W = 1000, H = 260, PAD = { l: 36, r: 12, t: 12, b: 26 };

export function TrendChart({ series }: { series: SeriesPoint[] }) {
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    const max = Math.max(4, ...series.map((p) => Math.max(p.views, p.videos)));
    const x = (i: number) => PAD.l + (i / Math.max(1, series.length - 1)) * (W - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - v / max) * (H - PAD.t - PAD.b);
    const line = (key: 'views' | 'videos') =>
      series.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
    const area = (key: 'views' | 'videos') =>
      `${line(key)} L${x(series.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
    const ticks = [0, 0.5, 1].map((f) => ({ v: Math.round(max * f), y: y(max * f) }));
    return { max, x, y, line, area, ticks };
  }, [series]);

  if (!series.length) return <div className="empty">No data yet</div>;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (series.length - 1));
    setHover(Math.max(0, Math.min(series.length - 1, i)));
  };

  const h = hover !== null ? series[hover] : null;
  const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="chart-wrap chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="Page views and video plays per minute, last 60 minutes">
        <defs>
          <linearGradient id="gViews" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--views)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--views)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gVideos" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--video)" stopOpacity="0.3" />
            <stop offset="1" stopColor="var(--video)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {geo.ticks.map((t) => (
          <g key={t.v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={t.y} y2={t.y} stroke="var(--grid)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <text x={PAD.l - 8} y={t.y + 4} textAnchor="end" fontSize="11" fill="var(--text-3)" className="num">{t.v}</text>
          </g>
        ))}
        {[0, 15, 30, 45, 59].map((i) => series[i] && (
          <text key={i} x={geo.x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === 59 ? 'end' : 'middle'} fontSize="11" fill="var(--text-3)" className="num">
            {timeLabel(series[i].t)}
          </text>
        ))}
        <path d={geo.area('views')} fill="url(#gViews)" />
        <path d={geo.area('videos')} fill="url(#gVideos)" />
        <path d={geo.line('views')} fill="none" stroke="var(--views)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path d={geo.line('videos')} fill="none" stroke="var(--video)" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {h && hover !== null && (
          <g>
            <line x1={geo.x(hover)} x2={geo.x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--text-3)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            <circle cx={geo.x(hover)} cy={geo.y(h.views)} r="5" fill="var(--views)" stroke="var(--bg)" strokeWidth="2" />
            <circle cx={geo.x(hover)} cy={geo.y(h.videos)} r="5" fill="var(--video)" stroke="var(--bg)" strokeWidth="2" />
          </g>
        )}
        {/* live-edge marker */}
        <circle cx={geo.x(series.length - 1)} cy={geo.y(series[series.length - 1].views)} r="4" fill="var(--views)">
          <animate attributeName="r" values="3;6;3" dur="1.6s" repeatCount="indefinite" />
        </circle>
      </svg>
      {h && hover !== null && (
        <div className="tip" style={{ left: `${(geo.x(hover) / W) * 100}%`, top: `${(Math.min(geo.y(h.views), geo.y(h.videos)) / H) * 100}%`, marginTop: -10 }}>
          <div className="num" style={{ color: 'var(--text-2)', marginBottom: 4 }}>{timeLabel(h.t)}</div>
          <div><b>Views</b><span className="num">{h.views}</span></div>
          <div><b>Video plays</b><span className="num">{h.videos}</span></div>
        </div>
      )}
    </div>
  );
}
