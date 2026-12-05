import { BOT_HOGQL } from './bots';
import type {
  ButtonRow,
  CityRow,
  FeedItem,
  FeedKind,
  LivePayload,
  PeriodTotals,
  PeriodsPayload,
  SeriesPoint,
  Totals,
  Window5m,
} from './types';

const HOST = (process.env.POSTHOG_HOST || 'https://us.posthog.com').replace(/\/$/, '');
const KEY = process.env.POSTHOG_API_KEY || '';
const PROJECT = process.env.POSTHOG_PROJECT_ID || '';
// Optional host scope. Empty = every property in the PostHog project.
const SITE_HOST = process.env.POSTHOG_HOST_FILTER || '';
const SITE = SITE_HOST ? `properties.$host = '${SITE_HOST.replace(/'/g, "\\'")}'` : '1 = 1';

export function isConfigured(): boolean {
  return KEY.length > 0 && PROJECT.length > 0;
}

export function sourceLabel(): string {
  return `${HOST.replace(/^https?:\/\//, '')} · project ${PROJECT}`;
}

// ---------- HogQL fragments (shared across every query) ----------

const CLICK = `(event = '$autocapture' AND properties.$event_type = 'click')`;
// elements_chain starts with the clicked element; "a.btn:attr..." or "button:..."
const BUTTON = `(${CLICK} AND match(elements_chain, '^(a|button|input)[.:]'))`;

function extraVideoEvents(): string[] {
  return (process.env.POSTHOG_VIDEO_EVENTS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => `'${s.replace(/'/g, "\\'")}'`);
}
/** A video *play*. The player also emits pause/progress/leave/finish; those are not plays. */
function videoExpr(): string {
  return `(event IN ('video_play'${extraVideoEvents().map((e) => `, ${e}`).join('')}))`;
}
/** Video events worth a line in the feed: starts and completions. */
function feedVideoExpr(): string {
  return `(event IN ('video_play', 'video_finish'${extraVideoEvents().map((e) => `, ${e}`).join('')}))`;
}

const BUTTON_LABEL = `extract(elements_chain, 'text="([^"]*)"')`;

// ---------- transport ----------

type Row = unknown[];

async function hogql(query: string, timeoutMs = 25_000): Promise<Row[]> {
  const res = await fetch(`${HOST}/api/projects/${PROJECT}/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
    },
    // force_blocking: PostHog otherwise serves its own cached result for an
    // identical query for several minutes, which froze the chart and watermark.
    body: JSON.stringify({ query: { kind: 'HogQLQuery', query }, refresh: 'force_blocking' }),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`PostHog ${res.status}: ${text.slice(0, 300)}`);
  }
  const json = (await res.json()) as { results?: Row[] };
  return json.results ?? [];
}

const n = (v: unknown): number => (typeof v === 'number' ? v : Number(v) || 0);
const s = (v: unknown): string | null =>
  v === null || v === undefined || v === '' ? null : String(v);

// ---------- queries ----------

/** Today's totals and the 5-minute window in ONE query, so they are always
 *  consistent with each other and with the feed fetched in the same tick. */
export async function fetchCounts(): Promise<{ totals: Totals; window: Window5m }> {
  const VIDEO = videoExpr();
  const R = `timestamp > now() - INTERVAL 5 MINUTE`;
  const [row] = await hogql(`
    SELECT
      countIf(event = '$pageview'),
      countIf(${CLICK}),
      countIf(${VIDEO}),
      countIf(event = 'video_finish'),
      countIf(${BUTTON}),
      count(DISTINCT distinct_id),
      countIf(event = '$pageview' AND ${BOT_HOGQL}),
      count(DISTINCT if(${BOT_HOGQL}, distinct_id, NULL)),
      countIf(event = '$pageview' AND ${R}),
      countIf(${CLICK} AND ${R}),
      countIf(${VIDEO} AND ${R}),
      countIf(event = 'video_finish' AND ${R}),
      count(DISTINCT if(${R}, distinct_id, NULL))
    FROM events
    WHERE timestamp >= toStartOfDay(now()) AND ${SITE}
  `);
  const r = row ?? [];
  return {
    totals: { views: n(r[0]), clicks: n(r[1]), videos: n(r[2]), finished: n(r[3]), buttons: n(r[4]), visitors: n(r[5]), botViews: n(r[6]), botVisitors: n(r[7]) },
    window: { views: n(r[8]), clicks: n(r[9]), videos: n(r[10]), finished: n(r[11]), active: n(r[12]) },
  };
}

function periodColumns(extra = ''): string {
  return `
    countIf(event = '$pageview'${extra}),
    uniqIf(distinct_id, event = '$pageview'${extra}),
    countIf(${CLICK}${extra}),
    countIf(${videoExpr()}${extra}),
    countIf(event = 'video_finish'${extra}),
    countIf(event = '$pageview' AND ${BOT_HOGQL}${extra})
  `;
}

const YESTERDAY = `(timestamp >= toStartOfDay(now()) - INTERVAL 1 DAY AND timestamp < toStartOfDay(now()))`;
const TODAY = `(timestamp >= toStartOfDay(now()))`;

function toPeriodTotals(row: Row | undefined, from: number): PeriodTotals {
  const r = row ?? [];
  return { views: n(r[from]), visitors: n(r[from + 1]), clicks: n(r[from + 2]), videos: n(r[from + 3]), finished: n(r[from + 4]), botViews: n(r[from + 5]) };
}

function emptyPeriod(): PeriodTotals {
  return { views: 0, visitors: 0, clicks: 0, videos: 0, finished: 0, botViews: 0 };
}

/** Lifetime, yesterday and today-at-snapshot totals in ONE scan. The page adds
 *  the live delta since `todayAt` to `allTime`, so the total ticks with traffic
 *  without re-scanning history. Expensive, so cached and served on its own
 *  endpoint rather than delaying the board. */
export async function fetchPeriodTotals(): Promise<PeriodsPayload> {
  const [row] = await hogql(`
    SELECT
      ${periodColumns()},
      ${periodColumns(` AND ${YESTERDAY}`)},
      ${periodColumns(` AND ${TODAY}`)}
    FROM events
    WHERE ${SITE}
  `, 55_000);
  return {
    allTime: toPeriodTotals(row, 0),
    yesterday: toPeriodTotals(row, 6),
    todayAt: toPeriodTotals(row, 12),
  };
}

export async function fetchSeries(): Promise<SeriesPoint[]> {
  const rows = await hogql(`
    SELECT
      toStartOfMinute(timestamp) AS m,
      countIf(event = '$pageview'),
      countIf(${videoExpr()})
    FROM events
    WHERE timestamp > now() - INTERVAL 62 MINUTE AND ${SITE}
    GROUP BY m
    ORDER BY m ASC
  `);
  return fillMinutes(
    rows.map((r) => ({ t: String(r[0]), views: n(r[1]), videos: n(r[2]) })),
  );
}

export async function fetchCities(): Promise<CityRow[]> {
  const rows = await hogql(`
    SELECT
      properties.$geoip_city_name,
      properties.$geoip_country_code,
      count()
    FROM events
    WHERE event = '$pageview'
      AND timestamp >= toStartOfDay(now())
      AND ${SITE}
      AND properties.$geoip_city_name IS NOT NULL
      AND NOT ${BOT_HOGQL}
    GROUP BY properties.$geoip_city_name, properties.$geoip_country_code
    ORDER BY count() DESC
    LIMIT 12
  `);
  return rows.map((r) => ({ city: String(r[0]), country: s(r[1]), count: n(r[2]) }));
}

export async function fetchButtons(): Promise<ButtonRow[]> {
  const rows = await hogql(`
    SELECT ${BUTTON_LABEL} AS label, count()
    FROM events
    WHERE ${BUTTON}
      AND timestamp >= toStartOfDay(now())
      AND ${SITE}
      AND ${BUTTON_LABEL} != ''
    GROUP BY label
    ORDER BY count() DESC
    LIMIT 10
  `);
  return rows.map((r) => ({ label: String(r[0]), count: n(r[1]) }));
}

const FEED_ROWS = 80;

/** Newest processed rows, plus the watermark (newest processed timestamp). */
export async function fetchFeed(): Promise<{ feed: FeedItem[]; processedUntil: string | null }> {
  const VIDEO = feedVideoExpr();
  const rows = await hogql(`
    SELECT
      uuid,
      timestamp,
      event,
      properties.$ip,
      properties.$geoip_city_name,
      properties.$geoip_country_code,
      properties.$pathname,
      properties.$device_type,
      properties.$browser,
      properties.$os,
      elements_chain,
      ${BOT_HOGQL},
      ${BUTTON},
      properties.$host,
      properties.$device_model
    FROM events
    WHERE timestamp > now() - INTERVAL 10 MINUTE
      AND ${SITE}
      AND (event = '$pageview' OR ${CLICK} OR ${VIDEO})
    ORDER BY timestamp DESC
    LIMIT ${FEED_ROWS}
  `);
  // PostHog can hand back the same uuid twice (SDK retries); keep the first.
  const seen = new Set<string>();
  const unique = rows.filter((r) => {
    const id = String(r[0]);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const items = unique.map((r) => {
    const event = String(r[2]);
    const isButton = Boolean(r[12]);
    const chain = s(r[10]) ?? '';
    const label = event === 'video_finish' ? 'finished the video'
      : event.startsWith('video') ? 'played the video'
      : chain.match(/text="([^"]*)"/)?.[1] ?? null;
    return {
      id: String(r[0]),
      ts: new Date(String(r[1])).toISOString(),
      kind: kindOf(event, isButton),
      event,
      ip: s(r[3]),
      city: s(r[4]),
      country: s(r[5]),
      host: s(r[13]),
      path: s(r[6]),
      device: s(r[7]),
      model: s(r[14]),
      browser: s(r[8]),
      os: s(r[9]),
      label,
      bot: Boolean(r[11]),
    };
  });
  return { feed: items, processedUntil: items[0]?.ts ?? null };
}

function kindOf(event: string, isButton: boolean): FeedKind {
  if (event === '$pageview') return 'view';
  if (event === '$autocapture') return isButton ? 'button' : 'click';
  if (/video/i.test(event)) return 'video';
  return 'other';
}

/** PostHog ingests with roughly a minute of lag; the current minute and the one
 *  before it are still filling, so the chart stops at the last complete minute
 *  rather than ending in a fake nosedive. */
const SERIES_LAG_MIN = 2;

/** Pad to a dense 60-slot minute series so the chart has no gaps. */
export function fillMinutes(points: SeriesPoint[]): SeriesPoint[] {
  const byMin = new Map<number, SeriesPoint>();
  for (const p of points) {
    const t = new Date(p.t.includes('T') ? p.t : p.t.replace(' ', 'T') + 'Z').getTime();
    byMin.set(Math.floor(t / 60000), p);
  }
  const lastMin = Math.floor(Date.now() / 60000) - SERIES_LAG_MIN;
  const out: SeriesPoint[] = [];
  for (let m = lastMin - 59; m <= lastMin; m++) {
    const p = byMin.get(m);
    out.push({
      t: new Date(m * 60000).toISOString(),
      views: p?.views ?? 0,
      videos: p?.videos ?? 0,
    });
  }
  return out;
}

// ---------- cache + assembly ----------
// Two tiers so a 5s browser poll (or 5 open tabs) never exceeds PostHog's
// query rate limit (1,200/h): counts+series+feed every 12s (900/h), city and
// button leaderboards every 60s (120/h). Counts and feed ids come from the same
// tick, and reconciliation is by timestamp watermark, so it costs the same at
// any traffic volume and can never make a tile dip.

interface Tier<T> { at: number; data: T | null; inflight: Promise<T> | null }
const fast: Tier<{ totals: Totals; window: Window5m; series: SeriesPoint[]; feed: FeedItem[]; processedUntil: string | null }> = { at: 0, data: null, inflight: null };
const slow: Tier<{ cities: CityRow[]; buttons: ButtonRow[] }> = { at: 0, data: null, inflight: null };
// Lifetime/yesterday aggregates: expensive, but they change slowly.
const periods: Tier<PeriodsPayload> = { at: 0, data: null, inflight: null };

async function through<T>(tier: Tier<T>, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const age = Date.now() - tier.at;
  if (tier.data && age < ttlMs) return tier.data;
  if (tier.inflight) return tier.inflight;
  tier.inflight = load()
    .then((d) => { tier.data = d; tier.at = Date.now(); return d; })
    .finally(() => { tier.inflight = null; });
  return tier.inflight;
}

export async function buildLivePayload(): Promise<LivePayload> {
  let error: string | undefined;
  const [f, sl] = await Promise.all([
    through(fast, 12_000, async () => {
      const [counts, series, feed] = await Promise.all([fetchCounts(), fetchSeries(), fetchFeed()]);
      return { ...counts, series, feed: feed.feed, processedUntil: feed.processedUntil };
    }).catch((e: Error) => { error = e.message; return fast.data; }),
    through(slow, 60_000, async () => {
      const cities = await fetchCities();
      return { cities, buttons: [] as ButtonRow[] };
    }).catch((e: Error) => { error = error ?? e.message; return slow.data; }),
  ]);

  return {
    mode: 'live',
    generatedAt: new Date().toISOString(),
    source: sourceLabel(),
    totals: f?.totals ?? { views: 0, clicks: 0, videos: 0, finished: 0, buttons: 0, visitors: 0, botViews: 0, botVisitors: 0 },
    window: f?.window ?? { views: 0, clicks: 0, videos: 0, finished: 0, active: 0 },
    series: f?.series ?? fillMinutes([]),
    cities: sl?.cities ?? [],
    buttons: sl?.buttons ?? [],
    feed: f?.feed ?? [],
    processedUntil: f?.processedUntil ?? null,
    error,
  };
}

/** Lifetime/yesterday totals on their own endpoint, so a slow cold scan never
 *  delays the live tiles. Cached for 10 minutes per instance. */
export async function buildPeriodsPayload(): Promise<PeriodsPayload> {
  try {
    return await through(periods, 10 * 60_000, fetchPeriodTotals);
  } catch {
    return periods.data ?? { allTime: emptyPeriod(), yesterday: emptyPeriod(), todayAt: emptyPeriod() };
  }
}
