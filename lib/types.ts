export type FeedKind = 'view' | 'click' | 'button' | 'video' | 'other';

export interface FeedItem {
  id: string;
  ts: string;
  kind: FeedKind;
  event: string;
  ip: string | null;
  city: string | null;
  country: string | null;
  host: string | null;
  path: string | null;
  device: string | null;
  /** e.g. "TECNO KM4", "Infinix X6840", "iPhone" */
  model: string | null;
  browser: string | null;
  os: string | null;
  label: string | null;
  bot: boolean;
  /** Came from the live stream; city/IP not known yet. */
  provisional?: boolean;
}

export interface SeriesPoint {
  t: string;
  views: number;
  videos: number;
}

export interface CityRow {
  city: string;
  country: string | null;
  count: number;
}

export interface ButtonRow {
  label: string;
  count: number;
}

export interface Totals {
  views: number;
  clicks: number;
  videos: number;
  finished: number;
  buttons: number;
  visitors: number;
  botViews: number;
  botVisitors: number;
}

/** Aggregates for a calendar period (all time or yesterday). */
export interface PeriodTotals {
  views: number;
  visitors: number;
  clicks: number;
  videos: number;
  finished: number;
  botViews: number;
}

/** All-time/yesterday totals plus today's counts at the moment they were read,
 *  so the page can keep all-time ticking with live events without re-scanning. */
export interface PeriodsPayload {
  allTime: PeriodTotals;
  yesterday: PeriodTotals;
  todayAt: PeriodTotals;
}

export interface Window5m {
  views: number;
  clicks: number;
  videos: number;
  finished: number;
  active: number;
}

export interface LivePayload {
  mode: 'live' | 'demo';
  generatedAt: string;
  source: string;
  totals: Totals;
  periods?: {
    allTime: PeriodTotals;
    yesterday: PeriodTotals;
  };
  window: Window5m;
  series: SeriesPoint[];
  cities: CityRow[];
  buttons: ButtonRow[];
  feed: FeedItem[];
  /** Timestamp of the newest event PostHog had processed when `totals` was
   *  computed. Stream events newer than this are not in `totals` yet. */
  processedUntil: string | null;
  error?: string;
}
