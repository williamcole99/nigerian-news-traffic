'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FeedItem, LivePayload, PeriodTotals, PeriodsPayload } from '@/lib/types';
import { flag, fmt, pct } from '@/lib/format';
import { StatTile } from '@/components/StatTile';
import { TrendChart } from '@/components/TrendChart';
import { BarList } from '@/components/BarList';
import { LiveFeed } from '@/components/LiveFeed';
import { Ticker } from '@/components/Ticker';
import { PeriodStats } from '@/components/PeriodStats';
import { useLiveStream } from '@/components/useLiveStream';

const POLL_MS = 5000;
const EXTRA_WINDOW_MS = 10 * 60 * 1000; // stream events older than this are dropped

export default function Dashboard() {
  const [data, setData] = useState<LivePayload | null>(null);
  const [periods, setPeriods] = useState<PeriodsPayload | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [now, setNow] = useState(0); // set after mount: avoids SSR/CSR clock mismatch
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const seen = useRef<Set<string>>(new Set());
  const first = useRef(true);

  const onHit = useCallback((item: FeedItem) => {
    seen.current.add(item.id);
    setNewIds((prev) => { const n = new Set(prev); n.add(item.id); return n; });
  }, []);
  const stream = useLiveStream(onHit);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/live', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as LivePayload;
      const fresh = new Set<string>();
      for (const e of payload.feed) {
        if (!seen.current.has(e.id)) { seen.current.add(e.id); if (!first.current) fresh.add(e.id); }
      }
      first.current = false;
      if (seen.current.size > 5000) seen.current = new Set(payload.feed.map((e) => e.id));
      setNewIds((prev) => { const n = new Set<string>(); for (const id of prev) if (n.size < 400) n.add(id); for (const id of fresh) n.add(id); return n; });
      setData(payload);
      setFetchError(null);
    } catch (e) {
      setFetchError((e as Error).message);
    }
  }, []);

  const loadPeriods = useCallback(async () => {
    try {
      const res = await fetch('/api/periods', { cache: 'no-store' });
      if (!res.ok) return;
      const body = (await res.json()) as { periods: PeriodsPayload };
      setPeriods(body.periods);
    } catch {
      // periods are supplementary; keep the last good values
    }
  }, []);

  useEffect(() => {
    setNow(Date.now());
    load();
    loadPeriods();
    const poll = setInterval(load, POLL_MS);
    const pollPeriods = setInterval(loadPeriods, 60_000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(poll); clearInterval(pollPeriods); clearInterval(tick); };
  }, [load, loadPeriods]);

  // ---- merge: poll rows (rich) win; stream rows (instant) fill the gap until the
  //      event has been processed and shows up in the poll ----
  const merged = useMemo(() => {
    const pollFeed = data?.feed ?? [];
    const pollIds = new Set(pollFeed.map((e) => e.id));
    // Everything PostHog had processed when the totals were computed has
    // ts <= watermark. Stream events newer than that are not counted yet.
    const watermark = data?.processedUntil ? Date.parse(data.processedUntil) : -Infinity;
    const extra = { views: 0, clicks: 0, videos: 0, finished: 0, buttons: 0 };
    const unseen: FeedItem[] = [];
    const cutoff = Date.now() - EXTRA_WINDOW_MS;
    for (const it of stream.items.values()) {
      if (pollIds.has(it.id)) continue;
      const ts = Date.parse(it.ts);
      if (ts <= watermark || ts < cutoff) continue;
      unseen.push(it);
      if (it.kind === 'view') extra.views++;
      else if (it.kind === 'click') extra.clicks++;
      else if (it.kind === 'button') { extra.clicks++; extra.buttons++; }
      else if (it.kind === 'video') { if (it.event === 'video_finish') extra.finished++; else extra.videos++; }
    }
    const feed = [...pollFeed, ...unseen].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 60);
    return { feed, extra };
    // stream.version changes whenever the stream map changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, stream.version]);

  const t = data?.totals;
  const w = data?.window;
  const x = merged.extra;
  // All-time = cached lifetime totals + traffic that arrived after the snapshot.
  // The streak between today and the snapshot keeps the total ticking live.
  const allTime: PeriodTotals | null = (() => {
    if (!periods) return null;
    if (!t) return periods.allTime;
    const since = (snapshot: number, now: number) => Math.max(0, now - snapshot);
    return {
      views: periods.allTime.views + since(periods.todayAt.views, t.views + x.views),
      // Distinct visitors are not additive across days; keep the exact snapshot
      // value and let the next periods refresh move it, so nobody is counted twice.
      visitors: periods.allTime.visitors,
      clicks: periods.allTime.clicks + since(periods.todayAt.clicks, t.clicks + x.clicks),
      videos: periods.allTime.videos + since(periods.todayAt.videos, t.videos + x.videos),
      finished: periods.allTime.finished + since(periods.todayAt.finished, t.finished + x.finished),
      botViews: periods.allTime.botViews + since(periods.todayAt.botViews, t.botViews),
    };
  })();
  const connected = data?.mode === 'live' && !data.error && !fetchError;
  const notConfigured = data?.mode === 'live' && data.error?.startsWith('NOT_CONFIGURED');
  const streamOn = stream.status === 'live' || stream.status === 'demo';

  return (
    <main className="shell">
      <header className="hdr">
        <div className="hdr-left">
          <span className={`pulse${connected || data?.mode === 'demo' ? '' : ' off'}`} aria-hidden />
          <h1>Live Traffic <span>/ real-time</span></h1>
          {data?.mode === 'demo' && <span className="badge demo">Demo data</span>}
          {data?.mode === 'live' && connected && <span className="badge live">Live · PostHog</span>}
          {(fetchError || data?.error) && <span className="badge err">{notConfigured ? 'Not connected' : 'Reconnecting'}</span>}
          <span className={`stream ${streamOn ? 'on' : 'off'}`} title="Events pushed straight from PostHog as they happen">
            <i /> stream {streamOn ? `${stream.perMinute}/min` : stream.status}
          </span>
        </div>
        <div className="hdr-right">
          <span>{data?.source ?? '—'}</span>
          <span className="num">
            {data ? `updated ${Math.max(0, Math.round((now - new Date(data.generatedAt).getTime()) / 1000))}s ago` : 'loading…'}
          </span>
          <span className="clock num">{now ? new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}</span>
        </div>
      </header>

      <Ticker data={data} />

      {(fetchError || data?.error) && (
        <div className="err-bar">{fetchError ?? data?.error}</div>
      )}

      <section className="tiles">
        <StatTile label="Active now" value={w?.active ?? 0} accent="var(--human)" sub="visitors, last 5 min" chip={{ text: 'LIVE', tone: 'up' }} />
        <StatTile label="Page views" value={(t?.views ?? 0) + x.views} accent="var(--views)" sub="today" chip={{ text: `+${(w?.views ?? 0) + x.views} / 5m`, tone: 'neutral' }} />
        <StatTile label="Video plays" value={(t?.videos ?? 0) + x.videos} accent="var(--video)" sub="today" chip={{ text: `+${(w?.videos ?? 0) + x.videos} / 5m`, tone: 'neutral' }} />
        <StatTile label="Videos finished" value={(t?.finished ?? 0) + x.finished} accent="var(--video)" sub="watched to the end" chip={{ text: `+${(w?.finished ?? 0) + x.finished} / 5m`, tone: 'neutral' }} />
        <StatTile label="Bots" value={t?.botViews ?? 0} accent="var(--bot)" sub={`of ${fmt((t?.views ?? 0) + x.views)} views`} chip={{ text: `${pct(t?.botViews ?? 0, (t?.views ?? 0) + x.views)}%`, tone: 'bot' }} />
      </section>

      <section className="periods">
        <PeriodStats title="All time" note="since tracking began" totals={allTime} />
        <PeriodStats title="Yesterday" note="full day, project timezone" totals={periods?.yesterday ?? null} />
      </section>

      <section className="row2">
        <div className="panel">
          <div className="panel-h">
            <h2>Last 60 minutes</h2>
            <div className="legend">
              <span><i style={{ background: 'var(--views)' }} />Page views</span>
              <span><i style={{ background: 'var(--video)' }} />Video plays</span>
            </div>
          </div>
          <TrendChart series={data?.series ?? []} />
        </div>
      </section>

      <section className="row3">
        <div className="panel">
          <div className="panel-h"><h2>Incoming traffic</h2><span className="sub num">{merged.feed.length} events · live</span></div>
          <LiveFeed items={merged.feed} newIds={newIds} now={now} />
        </div>
        <div className="side">
          <div className="panel">
            <div className="panel-h"><h2>Top cities</h2><span className="sub">human page views today</span></div>
            <BarList
              color="var(--views)"
              empty="No location data yet"
              items={(data?.cities ?? []).map((c) => ({ key: `${c.city}|${c.country}`, name: c.city, prefix: flag(c.country), suffix: c.country ?? undefined, count: c.count }))}
            />
          </div>
        </div>
      </section>
    </main>
  );
}
